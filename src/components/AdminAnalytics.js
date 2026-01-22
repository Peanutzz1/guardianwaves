import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { collection, query, getDocs, orderBy } from 'firebase/firestore';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import '../styles/admin-analytics.css';
import AdminMenu from './admin/AdminMenu';

const AdminAnalytics = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  
  // Graph date filters - preset ranges
  const [approvedVesselsRange, setApprovedVesselsRange] = useState('30');
  const [deletedVesselsRange, setDeletedVesselsRange] = useState('30');
  const [clientAccountsRange, setClientAccountsRange] = useState('30');
  
  // Custom date ranges
  const [approvedVesselsCustomDates, setApprovedVesselsCustomDates] = useState({ startDate: '', endDate: '' });
  const [deletedVesselsCustomDates, setDeletedVesselsCustomDates] = useState({ startDate: '', endDate: '' });
  const [clientAccountsCustomDates, setClientAccountsCustomDates] = useState({ startDate: '', endDate: '' });
  
  // Filter mode: 'preset' or 'custom'
  const [approvedVesselsFilterMode, setApprovedVesselsFilterMode] = useState('preset');
  const [deletedVesselsFilterMode, setDeletedVesselsFilterMode] = useState('preset');
  const [clientAccountsFilterMode, setClientAccountsFilterMode] = useState('preset');
  
  // Graph data
  const [approvedVesselsData, setApprovedVesselsData] = useState([]);
  const [deletedVesselsData, setDeletedVesselsData] = useState([]);
  const [clientAccountsData, setClientAccountsData] = useState([]);

  useEffect(() => {
    if (user) {
      fetchGraphData();
    }
  }, [
    user, 
    approvedVesselsRange, 
    deletedVesselsRange, 
    clientAccountsRange,
    approvedVesselsCustomDates,
    deletedVesselsCustomDates,
    clientAccountsCustomDates,
    approvedVesselsFilterMode,
    deletedVesselsFilterMode,
    clientAccountsFilterMode
  ]);
  
  // Helper function to group data by date
  const groupDataByDate = (data, dateField, dateRange, customStartDate = null, customEndDate = null) => {
    let startDate, endDate;
    
    if (customStartDate && customEndDate) {
      // Use custom date range
      startDate = new Date(customStartDate);
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date(customEndDate);
      endDate.setHours(23, 59, 59, 999);
    } else {
      // Use preset range
      startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(dateRange));
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date();
      endDate.setHours(23, 59, 59, 999);
    }
    
    const days = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
    
    // Initialize date buckets
    const buckets = {};
    
    // Determine grouping interval based on date range
    let interval = 'day'; // default
    if (days <= 7) interval = 'day';
    else if (days <= 30) interval = 'day';
    else if (days <= 90) interval = 'week';
    else interval = 'month';
    
    if (interval === 'day') {
      // Create daily buckets
      for (let i = 0; i < days; i++) {
        const date = new Date(startDate);
        date.setDate(date.getDate() + i);
        const key = date.toISOString().split('T')[0];
        buckets[key] = 0;
      }
    } else if (interval === 'week') {
      // Create weekly buckets
      const currentWeekStart = new Date(startDate);
      currentWeekStart.setDate(currentWeekStart.getDate() - currentWeekStart.getDay());
      while (currentWeekStart <= endDate) {
        const key = currentWeekStart.toISOString().split('T')[0];
        buckets[key] = 0;
        currentWeekStart.setDate(currentWeekStart.getDate() + 7);
      }
    } else {
      // Create monthly buckets
      const currentMonth = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
      while (currentMonth <= endDate) {
        const key = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, '0')}`;
        buckets[key] = 0;
        currentMonth.setMonth(currentMonth.getMonth() + 1);
      }
    }
    
    // Populate buckets
    data.forEach(item => {
      let date;
      if (item[dateField]) {
        date = item[dateField].toDate ? item[dateField].toDate() : new Date(item[dateField]);
      } else {
        return; // Skip if no date
      }
      
      if (date >= startDate) {
        let key;
        if (interval === 'day') {
          key = date.toISOString().split('T')[0];
        } else if (interval === 'week') {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
        } else {
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        }
        
        if (buckets[key] !== undefined) {
          buckets[key]++;
        }
      }
    });
    
    // Convert to array format for chart
    return Object.keys(buckets)
      .sort()
      .map(key => {
        let label;
        if (interval === 'day') {
          const date = new Date(key);
          label = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        } else if (interval === 'week') {
          const date = new Date(key);
          label = `Week of ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
        } else {
          // Month key is in format "YYYY-MM"
          const [year, month] = key.split('-');
          const date = new Date(parseInt(year), parseInt(month) - 1, 1);
          label = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        }
        return {
          date: key,
          label: label,
          count: buckets[key]
        };
      });
  };
  
  const fetchGraphData = async () => {
    try {
      setLoading(true);
      
      // Fetch approved vessels over time
      let approvedStartDate, approvedEndDate;
      if (approvedVesselsFilterMode === 'custom' && approvedVesselsCustomDates.startDate && approvedVesselsCustomDates.endDate) {
        approvedStartDate = new Date(approvedVesselsCustomDates.startDate);
        approvedStartDate.setHours(0, 0, 0, 0);
        approvedEndDate = new Date(approvedVesselsCustomDates.endDate);
        approvedEndDate.setHours(23, 59, 59, 999);
      } else {
        approvedStartDate = new Date();
        approvedStartDate.setDate(approvedStartDate.getDate() - parseInt(approvedVesselsRange));
        approvedStartDate.setHours(0, 0, 0, 0);
        approvedEndDate = new Date();
        approvedEndDate.setHours(23, 59, 59, 999);
      }
      
      let vesselsSnapshot;
      try {
        const vesselsRef = collection(db, 'vessels');
        const vesselsQ = query(vesselsRef, orderBy('submittedAt', 'desc'));
        vesselsSnapshot = await getDocs(vesselsQ);
      } catch (error) {
        const vesselsRef = collection(db, 'vessels');
        vesselsSnapshot = await getDocs(vesselsRef);
      }
      
      const allVessels = vesselsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        submittedAt: doc.data().submittedAt,
        reviewedAt: doc.data().reviewedAt
      }));
      
      // Filter approved vessels
      const approvedVessels = allVessels.filter(v => {
        if (v.submissionStatus !== 'approved' || v.isSoftDeleted) return false;
        
        let approvalDate = null;
        if (v.reviewedAt) {
          approvalDate = v.reviewedAt.toDate ? v.reviewedAt.toDate() : new Date(v.reviewedAt);
        } else if (v.submittedAt) {
          approvalDate = v.submittedAt.toDate ? v.submittedAt.toDate() : new Date(v.submittedAt);
        }
        
        return approvalDate && approvalDate >= approvedStartDate && approvalDate <= approvedEndDate;
      });
      
      const approvedData = groupDataByDate(
        approvedVessels, 
        'reviewedAt', 
        approvedVesselsRange,
        approvedVesselsFilterMode === 'custom' ? approvedVesselsCustomDates.startDate : null,
        approvedVesselsFilterMode === 'custom' ? approvedVesselsCustomDates.endDate : null
      );
      if (approvedData.length === 0) {
        approvedData.push({ date: new Date().toISOString().split('T')[0], label: 'Today', count: 0 });
      }
      setApprovedVesselsData(approvedData);
      
      // Fetch deleted vessels over time
      let deletedStartDate, deletedEndDate;
      if (deletedVesselsFilterMode === 'custom' && deletedVesselsCustomDates.startDate && deletedVesselsCustomDates.endDate) {
        deletedStartDate = new Date(deletedVesselsCustomDates.startDate);
        deletedStartDate.setHours(0, 0, 0, 0);
        deletedEndDate = new Date(deletedVesselsCustomDates.endDate);
        deletedEndDate.setHours(23, 59, 59, 999);
      } else {
        deletedStartDate = new Date();
        deletedStartDate.setDate(deletedStartDate.getDate() - parseInt(deletedVesselsRange));
        deletedStartDate.setHours(0, 0, 0, 0);
        deletedEndDate = new Date();
        deletedEndDate.setHours(23, 59, 59, 999);
      }
      
      let archivedSnapshot;
      try {
        const archivedRef = collection(db, 'archivedVessels');
        const archivedQ = query(archivedRef, orderBy('deletedAt', 'desc'));
        archivedSnapshot = await getDocs(archivedQ);
      } catch (error) {
        console.log('orderBy failed for archivedVessels, trying without:', error);
        const archivedRef = collection(db, 'archivedVessels');
        archivedSnapshot = await getDocs(archivedRef);
      }
      
      const archivedVessels = archivedSnapshot.docs
        .map(doc => ({
          id: doc.id,
          ...doc.data(),
          deletedAt: doc.data().deletedAt,
          entityType: doc.data().entityType
        }))
        .filter(v => {
          // Only include vessels (not other entity types like certificates)
          if (v.entityType !== 'vessels') return false;
          
          let archiveDate = null;
          if (v.deletedAt) {
            archiveDate = v.deletedAt.toDate ? v.deletedAt.toDate() : new Date(v.deletedAt);
          }
          return archiveDate && archiveDate >= deletedStartDate && archiveDate <= deletedEndDate;
        });
      
      console.log('Deleted vessels found:', archivedVessels.length);
      console.log('Sample deleted vessel:', archivedVessels[0]);
      
      const deletedData = groupDataByDate(
        archivedVessels, 
        'deletedAt', 
        deletedVesselsRange,
        deletedVesselsFilterMode === 'custom' ? deletedVesselsCustomDates.startDate : null,
        deletedVesselsFilterMode === 'custom' ? deletedVesselsCustomDates.endDate : null
      );
      if (deletedData.length === 0) {
        deletedData.push({ date: new Date().toISOString().split('T')[0], label: 'Today', count: 0 });
      }
      setDeletedVesselsData(deletedData);
      
      // Fetch client accounts over time
      let clientsStartDate, clientsEndDate;
      if (clientAccountsFilterMode === 'custom' && clientAccountsCustomDates.startDate && clientAccountsCustomDates.endDate) {
        clientsStartDate = new Date(clientAccountsCustomDates.startDate);
        clientsStartDate.setHours(0, 0, 0, 0);
        clientsEndDate = new Date(clientAccountsCustomDates.endDate);
        clientsEndDate.setHours(23, 59, 59, 999);
      } else {
        clientsStartDate = new Date();
        clientsStartDate.setDate(clientsStartDate.getDate() - parseInt(clientAccountsRange));
        clientsStartDate.setHours(0, 0, 0, 0);
        clientsEndDate = new Date();
        clientsEndDate.setHours(23, 59, 59, 999);
      }
      
      let clientsSnapshot;
      try {
        const clientsRef = collection(db, 'client');
        const clientsQ = query(clientsRef, orderBy('createdAt', 'desc'));
        clientsSnapshot = await getDocs(clientsQ);
      } catch (error) {
        const clientsRef = collection(db, 'client');
        clientsSnapshot = await getDocs(clientsRef);
      }
      
      const allClients = clientsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt || doc.data().timestamp
      })).filter(c => {
        let createdDate = null;
        if (c.createdAt) {
          createdDate = c.createdAt.toDate ? c.createdAt.toDate() : new Date(c.createdAt);
        }
        return createdDate && createdDate >= clientsStartDate && createdDate <= clientsEndDate;
      });
      
      const clientsData = groupDataByDate(
        allClients, 
        'createdAt', 
        clientAccountsRange,
        clientAccountsFilterMode === 'custom' ? clientAccountsCustomDates.startDate : null,
        clientAccountsFilterMode === 'custom' ? clientAccountsCustomDates.endDate : null
      );
      if (clientsData.length === 0) {
        clientsData.push({ date: new Date().toISOString().split('T')[0], label: 'Today', count: 0 });
      }
      setClientAccountsData(clientsData);
      
    } catch (error) {
      console.error('Error fetching graph data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="analytics-loading">
        <div className="loading-spinner"></div>
        <p>Loading analytics...</p>
      </div>
    );
  }

  return (
    <div className="admin-analytics">
      <AdminMenu />
      <div className="analytics-header">
        <h2>Analytics</h2>
      </div>

      <div className="analytics-grid">
        {/* Approved Vessels Graph */}
        <div className="analytics-card graph-card">
          <div className="graph-header">
            <h3>Approved Vessels Over Time</h3>
            <div className="graph-filter-controls">
              <select 
                value={approvedVesselsFilterMode} 
                onChange={(e) => setApprovedVesselsFilterMode(e.target.value)}
                className="graph-filter-mode"
              >
                <option value="preset">Preset</option>
                <option value="custom">Custom Range</option>
              </select>
              {approvedVesselsFilterMode === 'preset' ? (
                <select 
                  value={approvedVesselsRange} 
                  onChange={(e) => setApprovedVesselsRange(e.target.value)}
                  className="graph-filter-select"
                >
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 90 days</option>
                  <option value="365">Last year</option>
                </select>
              ) : (
                <div className="custom-date-range">
                  <input
                    type="date"
                    value={approvedVesselsCustomDates.startDate}
                    onChange={(e) => setApprovedVesselsCustomDates(prev => ({ ...prev, startDate: e.target.value }))}
                    className="date-input"
                    placeholder="Start Date"
                  />
                  <span className="date-separator">to</span>
                  <input
                    type="date"
                    value={approvedVesselsCustomDates.endDate}
                    onChange={(e) => setApprovedVesselsCustomDates(prev => ({ ...prev, endDate: e.target.value }))}
                    className="date-input"
                    placeholder="End Date"
                    max={new Date().toISOString().split('T')[0]}
                  />
                </div>
              )}
            </div>
          </div>
          <div className="graph-container">
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={approvedVesselsData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line 
                  type="monotone" 
                  dataKey="count" 
                  stroke="#10b981" 
                  strokeWidth={2}
                  name="Approved Vessels"
                  dot={{ fill: '#10b981', r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Deleted Vessels Graph */}
        <div className="analytics-card graph-card">
          <div className="graph-header">
            <h3>Deleted Vessels Over Time</h3>
            <div className="graph-filter-controls">
              <select 
                value={deletedVesselsFilterMode} 
                onChange={(e) => setDeletedVesselsFilterMode(e.target.value)}
                className="graph-filter-mode"
              >
                <option value="preset">Preset</option>
                <option value="custom">Custom Range</option>
              </select>
              {deletedVesselsFilterMode === 'preset' ? (
                <select 
                  value={deletedVesselsRange} 
                  onChange={(e) => setDeletedVesselsRange(e.target.value)}
                  className="graph-filter-select"
                >
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 90 days</option>
                  <option value="365">Last year</option>
                </select>
              ) : (
                <div className="custom-date-range">
                  <input
                    type="date"
                    value={deletedVesselsCustomDates.startDate}
                    onChange={(e) => setDeletedVesselsCustomDates(prev => ({ ...prev, startDate: e.target.value }))}
                    className="date-input"
                    placeholder="Start Date"
                  />
                  <span className="date-separator">to</span>
                  <input
                    type="date"
                    value={deletedVesselsCustomDates.endDate}
                    onChange={(e) => setDeletedVesselsCustomDates(prev => ({ ...prev, endDate: e.target.value }))}
                    className="date-input"
                    placeholder="End Date"
                    max={new Date().toISOString().split('T')[0]}
                  />
                </div>
              )}
            </div>
          </div>
          <div className="graph-container">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={deletedVesselsData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar 
                  dataKey="count" 
                  fill="#ef4444" 
                  name="Deleted Vessels"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Total Client Accounts Graph */}
        <div className="analytics-card graph-card">
          <div className="graph-header">
            <h3>Total Client Accounts Over Time</h3>
            <div className="graph-filter-controls">
              <select 
                value={clientAccountsFilterMode} 
                onChange={(e) => setClientAccountsFilterMode(e.target.value)}
                className="graph-filter-mode"
              >
                <option value="preset">Preset</option>
                <option value="custom">Custom Range</option>
              </select>
              {clientAccountsFilterMode === 'preset' ? (
                <select 
                  value={clientAccountsRange} 
                  onChange={(e) => setClientAccountsRange(e.target.value)}
                  className="graph-filter-select"
                >
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 90 days</option>
                  <option value="365">Last year</option>
                </select>
              ) : (
                <div className="custom-date-range">
                  <input
                    type="date"
                    value={clientAccountsCustomDates.startDate}
                    onChange={(e) => setClientAccountsCustomDates(prev => ({ ...prev, startDate: e.target.value }))}
                    className="date-input"
                    placeholder="Start Date"
                  />
                  <span className="date-separator">to</span>
                  <input
                    type="date"
                    value={clientAccountsCustomDates.endDate}
                    onChange={(e) => setClientAccountsCustomDates(prev => ({ ...prev, endDate: e.target.value }))}
                    className="date-input"
                    placeholder="End Date"
                    max={new Date().toISOString().split('T')[0]}
                  />
                </div>
              )}
            </div>
          </div>
          <div className="graph-container">
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={clientAccountsData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line 
                  type="monotone" 
                  dataKey="count" 
                  stroke="#3b82f6" 
                  strokeWidth={2}
                  name="New Clients"
                  dot={{ fill: '#3b82f6', r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminAnalytics;
