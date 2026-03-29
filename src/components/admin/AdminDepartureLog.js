import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../firebase';
import { collection, query, getDocs, getDocsFromServer, orderBy } from 'firebase/firestore';
import '../../styles/vessel-departure-log.css';
import '../../styles/admin-review.css';
import AdminMenu from './AdminMenu';

const AdminDepartureLog = () => {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState({ startDate: '', endDate: '' });
  const [movementTypeFilter, setMovementTypeFilter] = useState('all'); // all, arrival, departure
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const itemsPerPage = 15;

  useEffect(() => {
    if (user) {
      // Initial load - use cache for performance, but stats are calculated dynamically
      // If you see stale data, use the Refresh button to force server fetch
      fetchLogs(false, false);
    }
  }, [user]);

  // Refresh data when page becomes visible (handles tab switching)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && user) {
        // Refresh data when tab becomes visible to ensure accurate stats
        // Force server fetch to bypass cache
        fetchLogs(true, true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, dateFilter.startDate, dateFilter.endDate, movementTypeFilter]);

  const fetchLogs = async (isRefresh = false, forceServer = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      
      // Fetch from both collections: separate arrival logs and combined departure logs
      const arrivalLogsRef = collection(db, 'vesselArrivalLogs');
      const departureLogsRef = collection(db, 'vesselArrivalDepartureLogs');
      
      // Fetch from both collections in parallel
      const fetchCollection = async (logsRef, collectionName) => {
        try {
          const q = query(logsRef, orderBy('createdAt', 'desc'));
          if (forceServer || isRefresh) {
            return await getDocsFromServer(q);
          } else {
            return await getDocs(q);
          }
        } catch (orderError) {
          // If ordering fails (e.g., no index), fetch without ordering
          console.warn(`Could not order ${collectionName} by createdAt, fetching all logs:`, orderError);
          if (forceServer || isRefresh) {
            return await getDocsFromServer(logsRef);
          } else {
            return await getDocs(logsRef);
          }
        }
      };

      const [arrivalSnapshot, departureSnapshot] = await Promise.all([
        fetchCollection(arrivalLogsRef, 'vesselArrivalLogs'),
        fetchCollection(departureLogsRef, 'vesselArrivalDepartureLogs')
      ]);
      
      // Combine logs from both collections
      let logsData = [];
      
      // Process arrival logs
      arrivalSnapshot.docs.forEach(doc => {
        const data = doc.data();
        logsData.push({
          id: doc.id,
          ...data,
          createdAt: data.createdAt?.toDate() || new Date(),
          ata: data.ata,
          etd: data.etd,
          movementType: 'arrival', // Mark as arrival from separate collection
          collectionSource: 'vesselArrivalLogs' // Track which collection it came from
        });
      });
      
      // Process departure/combined logs
      departureSnapshot.docs.forEach(doc => {
        const data = doc.data();
        logsData.push({
          id: doc.id,
          ...data,
          createdAt: data.createdAt?.toDate() || new Date(),
          ata: data.ata,
          etd: data.etd,
          movementType: data.movementType || 'departure', // Use existing movementType or default to departure
          collectionSource: 'vesselArrivalDepartureLogs' // Track which collection it came from
        });
      });

      // Sort by creation date (newest first) in memory
      logsData.sort((a, b) => {
        const dateA = a.createdAt instanceof Date ? a.createdAt : new Date(a.createdAt);
        const dateB = b.createdAt instanceof Date ? b.createdAt : new Date(b.createdAt);
        return dateB - dateA;
      });

      setLogs(logsData);
      setLastRefreshed(new Date());
    } catch (error) {
      console.error('Error fetching logs:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Manual refresh handler - forces server fetch
  const handleRefresh = () => {
    fetchLogs(true, true);
  };

  const filteredLogs = logs.filter(log => {
    // Search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch = (
        log.vesselName?.toLowerCase().includes(searchLower) ||
        log.shippingCompany?.toLowerCase().includes(searchLower) ||
        log.captainName?.toLowerCase().includes(searchLower) ||
        log.lastPort?.toLowerCase().includes(searchLower) ||
        log.nextPort?.toLowerCase().includes(searchLower) ||
        log.userName?.toLowerCase().includes(searchLower) ||
        log.clearingOfficerName?.toLowerCase().includes(searchLower)
      );
      if (!matchesSearch) return false;
    }

    // Movement type filter - check dynamic movement type
    if (movementTypeFilter !== 'all') {
      const now = new Date();
      let isDeparture = false;
      
      // Logs from vesselArrivalLogs collection are always arrivals
      if (log.collectionSource === 'vesselArrivalLogs') {
        isDeparture = false;
      } else {
        // Check if log should be considered a departure
        if (log.movementType === 'departure') {
          isDeparture = true;
        } else if (log.etd) {
          // Even if originally logged as arrival, if ETD has passed, it's a departure
          const etdDate = log.etd.toDate ? log.etd.toDate() : new Date(log.etd);
          isDeparture = etdDate < now;
        }
      }
      
      if (movementTypeFilter === 'departure' && !isDeparture) return false;
      if (movementTypeFilter === 'arrival' && isDeparture) return false;
    }

    // Date filter
    if (dateFilter.startDate || dateFilter.endDate) {
      const logDate = log.createdAt;
      if (!logDate) return false;

      const logDateObj = logDate.toDate ? logDate.toDate() : new Date(logDate);
      const logDateOnly = new Date(logDateObj.getFullYear(), logDateObj.getMonth(), logDateObj.getDate());

      if (dateFilter.startDate) {
        const startDate = new Date(dateFilter.startDate);
        if (logDateOnly < startDate) return false;
      }

      if (dateFilter.endDate) {
        const endDate = new Date(dateFilter.endDate);
        endDate.setHours(23, 59, 59, 999); // Include the entire end date
        if (logDateOnly > endDate) return false;
      }
    }

    return true;
  });

  // Pagination calculations
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedLogs = filteredLogs.slice(startIndex, endIndex);

  const formatDate = (date) => {
    if (!date) return 'N/A';
    if (date.toDate) {
      date = date.toDate();
    }
    return new Date(date).toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Check if a date has passed (is in the past)
  const isDatePassed = (date) => {
    if (!date) return false;
    let dateObj;
    if (date.toDate) {
      dateObj = date.toDate();
    } else if (typeof date === 'string') {
      dateObj = new Date(date);
    } else {
      dateObj = new Date(date);
    }
    const now = new Date();
    return dateObj < now;
  };

  // Escape HTML to prevent XSS
  const escapeHtml = (text) => {
    if (!text) return '';
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return String(text).replace(/[&<>"']/g, (m) => map[m]);
  };

  // Handle print list functionality (batch printing)
  const handlePrintList = () => {
    // Determine print title based on current filter
    let printTitle = 'Vessel Departure & Arrival Log';
    if (movementTypeFilter === 'arrival') {
      printTitle = 'Vessel Arrival Log';
    } else if (movementTypeFilter === 'departure') {
      printTitle = 'Vessel Departure Log';
    }

    // Create a new window for printing
    const printWindow = window.open('', '_blank');
    
    const logsToPrint = filteredLogs; // Use filtered logs
    
    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${escapeHtml(printTitle)}</title>
          <style>
            @page {
              size: A4 landscape;
              margin: 8mm;
            }
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', sans-serif;
              font-size: 8px;
              color: #2c3e50;
              background: white;
              padding: 3mm;
            }
            .print-header {
              text-align: center;
              margin-bottom: 6px;
              padding-bottom: 4px;
              border-bottom: 2px solid #0A4D68;
            }
            .print-header h1 {
              font-size: 18px;
              font-weight: 700;
              color: #0A4D68;
              margin-bottom: 2px;
            }
            .print-header .subtitle {
              font-size: 10px;
              color: #6c757d;
            }
            .print-info {
              margin-bottom: 6px;
              font-size: 8px;
              color: #6c757d;
            }
            .print-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 6px;
            }
            .print-table thead {
              background-color: #0A4D68;
              color: white;
            }
            .print-table th {
              padding: 5px 4px;
              text-align: left;
              font-size: 7px;
              font-weight: bold !important;
              font-weight: 700;
              text-transform: uppercase;
              border: 1px solid #088395;
              line-height: 1.2;
              color: #000000 !important;
            }
            .print-table thead th {
              font-weight: bold !important;
              font-weight: 700;
              color: #000000 !important;
            }
            .print-table td {
              padding: 4px 3px;
              border: 1px solid #dee2e6;
              font-size: 7px;
              vertical-align: top;
              line-height: 1.3;
            }
            .print-table tbody tr:nth-child(even) {
              background-color: #f8f9fa;
            }
            .print-table tbody tr:hover {
              background-color: #e9ecef;
            }
            .vessel-name {
              font-weight: 600;
              color: #2c3e50;
            }
            .tonnage-info {
              font-size: 6px;
              color: #6c757d;
              display: block;
              margin-top: 1px;
            }
            .officer-info {
              font-size: 7px;
            }
            .officer-contact {
              font-size: 6px;
              color: #6c757d;
              margin-top: 1px;
            }
            .ata-cell {
              background-color: #e3f2fd !important;
              color: #0d47a1;
              font-weight: 500;
            }
            .etd-cell {
              background-color: #fff3cd !important;
              color: #856404;
              font-weight: 500;
            }
            .print-footer {
              margin-top: 8px;
              padding-top: 6px;
              border-top: 1px solid #dee2e6;
              font-size: 7px;
              color: #6c757d;
              text-align: center;
            }
            @media print {
              body {
                padding: 0;
                margin: 0;
              }
              .no-print {
                display: none;
              }
              @page {
                size: A4 landscape;
                margin: 8mm;
              }
            }
          </style>
        </head>
        <body>
          <div class="print-header">
            <h1>${escapeHtml(printTitle)}</h1>
            <div class="subtitle">CGSS NAGA - Maritime File Management System</div>
          </div>

          <div class="print-info">
            <strong>Print Date:</strong> ${escapeHtml(formatDate(new Date()))} | 
            <strong>Total Records:</strong> ${logsToPrint.length} | 
            ${movementTypeFilter !== 'all' ? `<strong>Filter:</strong> ${movementTypeFilter === 'arrival' ? 'Arrivals Only' : 'Departures Only'} | ` : ''}
            ${dateFilter.startDate || dateFilter.endDate ? `<strong>Date Range:</strong> ${dateFilter.startDate || 'Any'} to ${dateFilter.endDate || 'Any'}` : ''}
          </div>

          <table class="print-table">
            <thead>
              <tr>
                 <th style="width: 6%;">Date & Time</th>
                 <th style="width: 9%;">Vessel Name</th>
                 <th style="width: 9%;">Shipping Company</th>
                 <th style="width: 6%;">Captain</th>
                 <th style="width: 5%;">Last Port</th>
                 <th style="width: 5%;">Next Port</th>
                 <th style="width: 7%;">↓ ATA</th>
                 <th style="width: 7%;">↑ ETD</th>
                 <th style="width: 5%;">Passengers</th>
                 <th style="width: 4%;">Crew</th>
                 <th style="width: 8%;">Rolling Cargo</th>
                 <th style="width: 8%;">Cargo Onboard</th>
                 <th style="width: 7%;">Clearing Officer</th>
              </tr>
            </thead>
            <tbody>
              ${logsToPrint.map((log, index) => {
                const now = new Date();
                let isDeparture = false;
                if (log.movementType === 'departure') {
                  isDeparture = true;
                } else if (log.etd) {
                  const etdDate = log.etd.toDate ? log.etd.toDate() : new Date(log.etd);
                  isDeparture = etdDate < now;
                }

                return `
                <tr>
                  <td>${escapeHtml(formatDate(log.createdAt))}</td>
                  <td>
                    <span class="vessel-name">${escapeHtml(log.vesselName || 'N/A')}</span>
                    ${log.grossTonnage ? `<span class="tonnage-info">${escapeHtml(log.grossTonnage)} GT / ${escapeHtml(log.netTonnage || 'N/A')} NT</span>` : ''}
                  </td>
                  <td>${escapeHtml(log.shippingCompany || 'N/A')}</td>
                  <td>${escapeHtml(log.captainName || 'N/A')}</td>
                  <td>${escapeHtml(log.lastPort || 'N/A')}</td>
                  <td>${escapeHtml(log.nextPort || 'N/A')}</td>
                  <td class="ata-cell">${log.ata ? escapeHtml(formatDate(log.ata)) : 'N/A'}</td>
                  <td class="etd-cell">${log.etd ? escapeHtml(formatDate(log.etd)) : 'N/A'}</td>
                  <td>${escapeHtml(log.numberOfPassengers || 'N/A')}</td>
                  <td>${escapeHtml(log.numberOfCrew || 'N/A')}</td>
                  <td>${escapeHtml(log.rollingCargo || 'N/A')}</td>
                  <td>${escapeHtml(log.cargoOnboard || 'N/A')}</td>
                  <td class="officer-info">
                    <div>${escapeHtml(log.clearingOfficerName || 'N/A')}</div>
                    ${log.clearingOfficerContact ? `<div class="officer-contact">${escapeHtml(log.clearingOfficerContact)}</div>` : ''}
                  </td>
                </tr>
                `;
              }).join('')}
              ${logsToPrint.length === 0 ? `
                <tr>
                  <td colspan="13" style="text-align: center; padding: 20px; color: #6c757d;">
                    No records found
                  </td>
                </tr>
              ` : ''}
            </tbody>
          </table>

          <div class="print-footer">
            <div>Generated by CGSS NAGA Maritime File Management System</div>
            <div>Page 1 of 1</div>
          </div>

          <script>
            window.onload = function() {
              window.print();
              window.onafterprint = function() {
                window.close();
              };
            };
          </script>
        </body>
      </html>
    `;
    
    printWindow.document.write(printContent);
    printWindow.document.close();
  };

  // Handle print functionality for single log
  const handlePrint = (log) => {
    // Create a new window for printing
    const printWindow = window.open('', '_blank');
    
    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Vessel Log - ${escapeHtml(log.vesselName || 'N/A')}</title>
          <style>
            @page {
              size: portrait;
              margin: 8mm;
            }
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif;
              font-size: 10px;
              color: #2c3e50;
              background: white;
              padding: 8px;
            }
            .print-header {
              background: linear-gradient(135deg, #0A4D68 0%, #088395 100%);
              color: white;
              padding: 10px 14px;
              border-radius: 6px;
              margin-bottom: 10px;
            }
            .print-header h1 {
              font-size: 20px;
              font-weight: 700;
              margin-bottom: 3px;
            }
            .print-header .tonnage {
              font-size: 12px;
              opacity: 0.9;
              margin-bottom: 4px;
            }
            .print-header .submitted {
              font-size: 10px;
              opacity: 0.9;
            }
            .print-content {
              display: grid;
              grid-template-columns: repeat(4, 1fr);
              gap: 6px;
              margin-bottom: 8px;
            }
            .print-section {
              background: white;
              border: 1px solid #e9ecef;
              border-radius: 5px;
              padding: 8px;
            }
            .print-section.highlight-ata {
              background: #e3f2fd;
              border: 2px solid #0d47a1;
            }
            .print-section.highlight-etd {
              background: #fff3cd;
              border: 2px solid #856404;
            }
            .print-label {
              font-size: 8px;
              font-weight: 600;
              color: #6c757d;
              text-transform: uppercase;
              letter-spacing: 0.2px;
              display: block;
              margin-bottom: 3px;
            }
            .print-section.highlight-ata .print-label {
              color: #0d47a1;
            }
            .print-section.highlight-etd .print-label {
              color: #856404;
            }
            .print-value {
              font-size: 11px;
              font-weight: 500;
              color: #2c3e50;
              line-height: 1.3;
            }
            .print-section.highlight-ata .print-value {
              font-weight: 600;
              color: #0d47a1;
            }
            .print-section.highlight-etd .print-value {
              font-weight: 600;
              color: #856404;
            }
            .print-cargo {
              background: #f8f9fa;
              border: 1px solid #e9ecef;
              border-radius: 5px;
              padding: 8px;
              margin-bottom: 8px;
            }
            .print-cargo h4 {
              font-size: 10px;
              font-weight: 600;
              color: #2c3e50;
              margin-bottom: 6px;
            }
            .print-cargo-grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 6px;
            }
            .print-footer {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 6px;
              margin-bottom: 8px;
              position: relative;
            }
            .print-badge {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 4px;
              padding: 5px 10px;
              border-radius: 14px;
              font-size: 10px;
              font-weight: 600;
            }
            .print-badge.departure {
              background: #fff3cd;
              color: #856404;
              border: 2px solid #ffc107;
            }
            .print-badge.arrival {
              background: #d4edda;
              color: #155724;
              border: 2px solid #28a745;
            }
            .print-title {
              text-align: center;
              font-size: 16px;
              font-weight: 700;
              color: #0A4D68;
              margin-bottom: 10px;
              padding-bottom: 6px;
              border-bottom: 2px solid #0A4D68;
            }
            .print-container {
              display: flex;
              flex-direction: column;
              height: 100%;
              max-height: 100vh;
            }
            .print-main-content {
              display: flex;
              flex-direction: column;
              gap: 8px;
            }
            .print-left-column {
              display: flex;
              flex-direction: column;
              gap: 8px;
            }
            .print-badge-container {
              display: flex;
              align-items: center;
              justify-content: flex-end;
            }
            @media print {
              body {
                padding: 0;
                margin: 0;
              }
              .no-print {
                display: none;
              }
              .print-container {
                max-height: none;
              }
              @page {
                size: portrait;
                margin: 6mm;
              }
            }
          </style>
        </head>
        <body>
          <div class="print-container">
            <div class="print-title">Vessel Departure & Arrival Log</div>
            
            <div class="print-header">
              <h1>${escapeHtml(log.vesselName || 'N/A')}</h1>
              ${log.grossTonnage ? `<div class="tonnage">${escapeHtml(log.grossTonnage)} GT / ${escapeHtml(log.netTonnage || 'N/A')} NT</div>` : ''}
              <div class="submitted">Submitted: ${escapeHtml(formatDate(log.createdAt))}</div>
            </div>

            <div class="print-main-content">
              <div class="print-left-column">
                <div class="print-content">
                  <div class="print-section">
                    <span class="print-label">Shipping Company</span>
                    <div class="print-value">${escapeHtml(log.shippingCompany || 'N/A')}</div>
                  </div>
                  <div class="print-section">
                    <span class="print-label">Captain</span>
                    <div class="print-value">${escapeHtml(log.captainName || 'N/A')}</div>
                  </div>
                  <div class="print-section">
                    <span class="print-label">Last Port</span>
                    <div class="print-value">${escapeHtml(log.lastPort || 'N/A')}</div>
                  </div>
                  <div class="print-section">
                    <span class="print-label">Next Port</span>
                    <div class="print-value">${escapeHtml(log.nextPort || 'N/A')}</div>
                  </div>
                  <div class="print-section highlight-ata">
                    <span class="print-label">↓ ATA (Actual Time of Arrival)</span>
                    <div class="print-value">${log.ata ? escapeHtml(formatDate(log.ata)) : 'N/A'}</div>
                  </div>
                  <div class="print-section highlight-etd">
                    <span class="print-label">↑ ETD (Estimated Time of Departure)</span>
                    <div class="print-value">${log.etd ? escapeHtml(formatDate(log.etd)) : 'N/A'}</div>
                  </div>
                  <div class="print-section">
                    <span class="print-label">Passengers</span>
                    <div class="print-value">${escapeHtml(log.numberOfPassengers || 'N/A')}</div>
                  </div>
                  <div class="print-section">
                    <span class="print-label">Crew</span>
                    <div class="print-value">${escapeHtml(log.numberOfCrew || 'N/A')}</div>
                  </div>
                </div>

                ${(log.rollingCargo || log.cargoOnboard) ? `
                <div class="print-cargo">
                  <h4>Cargo Information</h4>
                  <div class="print-cargo-grid">
                    ${log.rollingCargo ? `
                    <div>
                      <span class="print-label">Rolling Cargo Onboard</span>
                      <div class="print-value">${escapeHtml(log.rollingCargo)}</div>
                    </div>
                    ` : ''}
                    ${log.cargoOnboard ? `
                    <div>
                      <span class="print-label">Cargo Onboard</span>
                      <div class="print-value">${escapeHtml(log.cargoOnboard)}</div>
                    </div>
                    ` : ''}
                  </div>
                </div>
                ` : ''}

                <div class="print-footer">
                  <div class="print-section">
                    <span class="print-label">Clearing Officer</span>
                    <div class="print-value">${escapeHtml(log.clearingOfficerName || 'N/A')}</div>
                    ${log.clearingOfficerContact ? `<div class="print-value" style="font-size: 9px; color: #6c757d; margin-top: 2px;">${escapeHtml(log.clearingOfficerContact)}</div>` : ''}
                  </div>
                  <div class="print-section">
                    <span class="print-label">Submitted By</span>
                    <div class="print-value">${escapeHtml(log.userName || 'N/A')}</div>
                  </div>
                  <div class="print-section print-badge-container">
                    <span class="print-badge ${log.movementType === 'departure' ? 'departure' : 'arrival'}">
                      ${log.movementType === 'departure' ? 'Departure' : 'Arrival'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <script>
            window.onload = function() {
              window.print();
              window.onafterprint = function() {
                window.close();
              };
            };
          </script>
        </body>
      </html>
    `;
    
    printWindow.document.write(printContent);
    printWindow.document.close();
  };

  // Get status based on movement type and dates
  const getMovementStatus = (log) => {
    const now = new Date();
    
    // Logs from separate arrival collection are always arrivals
    const isArrival = log.collectionSource === 'vesselArrivalLogs' || log.movementType === 'arrival';
    const isDeparture = log.collectionSource !== 'vesselArrivalLogs' && log.movementType === 'departure';
    
    if (isArrival) {
      if (log.ata) {
        const ataDate = log.ata.toDate ? log.ata.toDate() : new Date(log.ata);
        if (ataDate < now) {
          return { status: 'arrived', label: 'Arrived', color: '#28a745' };
        } else {
          return { status: 'scheduled', label: 'Scheduled Arrival', color: '#17a2b8' };
        }
      }
      return { status: 'pending', label: 'Pending', color: '#6c757d' };
    } else if (isDeparture) {
      if (log.etd) {
        const etdDate = log.etd.toDate ? log.etd.toDate() : new Date(log.etd);
        if (etdDate < now) {
          return { status: 'departed', label: 'Departed', color: '#ffc107' };
        } else {
          return { status: 'scheduled', label: 'Scheduled Departure', color: '#17a2b8' };
        }
      }
      return { status: 'pending', label: 'Pending', color: '#6c757d' };
    }
    
    return { status: 'unknown', label: 'Unknown', color: '#6c757d' };
  };

  // Get statistics - dynamically determine departures based on ETD
  const getStats = () => {
    const total = logs.length;
    const now = new Date();
    
    // Count arrivals: logs from vesselArrivalLogs collection OR logs that are arrivals with ETD hasn't passed yet
    const arrivals = logs.filter(log => {
      // Logs from separate arrival collection are always arrivals
      if (log.collectionSource === 'vesselArrivalLogs') {
        return true;
      }
      
      if (log.movementType === 'arrival') {
        // If it's an arrival, check if ETD has passed
        if (log.etd) {
          const etdDate = log.etd.toDate ? log.etd.toDate() : new Date(log.etd);
          // If ETD hasn't passed, it's still an arrival
          return etdDate >= now;
        }
        return true; // No ETD, so it's still an arrival
      }
      return false;
    }).length;
    
    // Count departures: logs that are departures OR have ETD that has passed
    // (but NOT logs from vesselArrivalLogs collection, those are always arrivals)
    const departures = logs.filter(log => {
      // Logs from separate arrival collection are never departures
      if (log.collectionSource === 'vesselArrivalLogs') {
        return false;
      }
      
      if (log.movementType === 'departure') {
        return true; // Explicitly marked as departure
      }
      // Check if ETD has passed (even if originally logged as arrival)
      if (log.etd) {
        const etdDate = log.etd.toDate ? log.etd.toDate() : new Date(log.etd);
        return etdDate < now; // ETD has passed, so it's a departure
      }
      return false;
    }).length;
    
    return { total, arrivals, departures };
  };

  const stats = getStats();

  if (loading) {
    return (
      <div className="admin-review-container">
        <AdminMenu />
        <div className="loading-screen">
          <div className="loading-spinner"></div>
          <p>Loading departure logs...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-review-container" style={{ padding: '12px 16px', maxWidth: '100%', overflowX: 'hidden' }}>
      <AdminMenu />
      <div className="admin-header" style={{ marginBottom: '12px', padding: '12px 16px' }}>
        <div className="admin-header-content">
          <div className="admin-title">
            <h1 style={{ marginBottom: '4px', fontSize: '24px' }}>Vessel Departure & Arrival Log</h1>
            <p style={{ margin: 0, fontSize: '13px' }}>Track and monitor all vessel departures and arrivals</p>
          </div>
        </div>
      </div>

      {/* Print and Refresh Buttons */}
      <div className="action-buttons-container" style={{ marginBottom: '12px', display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px', maxWidth: '100%', overflow: 'hidden', width: '100%', boxSizing: 'border-box' }}>
        <button
          onClick={handleRefresh}
          disabled={refreshing || loading}
          style={{
            padding: '10px 20px',
            border: '2px solid #28a745',
            borderRadius: '6px',
            backgroundColor: refreshing ? '#6c757d' : '#28a745',
            color: 'white',
            cursor: refreshing || loading ? 'not-allowed' : 'pointer',
            fontWeight: '600',
            fontSize: '14px',
            transition: 'all 0.2s ease',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 2px 4px rgba(40, 167, 69, 0.2)',
            whiteSpace: 'nowrap',
            flexShrink: 0,
            opacity: refreshing || loading ? 0.6 : 1
          }}
          onMouseEnter={(e) => {
            if (!refreshing && !loading) {
              e.currentTarget.style.backgroundColor = '#218838';
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = '0 4px 8px rgba(40, 167, 69, 0.3)';
            }
          }}
          onMouseLeave={(e) => {
            if (!refreshing && !loading) {
              e.currentTarget.style.backgroundColor = '#28a745';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = '0 2px 4px rgba(40, 167, 69, 0.2)';
            }
          }}
          title="Refresh data from server"
        >
          <i className={`fas fa-sync-alt ${refreshing ? 'fa-spin' : ''}`}></i>
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
        <button
          onClick={handlePrintList}
          style={{
            padding: '10px 20px',
            border: '2px solid #0A4D68',
            borderRadius: '6px',
            backgroundColor: '#0A4D68',
            color: 'white',
            cursor: 'pointer',
            fontWeight: '600',
            fontSize: '14px',
            transition: 'all 0.2s ease',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 2px 4px rgba(10, 77, 104, 0.2)',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#088395';
            e.currentTarget.style.transform = 'translateY(-1px)';
            e.currentTarget.style.boxShadow = '0 4px 8px rgba(10, 77, 104, 0.3)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#0A4D68';
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 2px 4px rgba(10, 77, 104, 0.2)';
          }}
        >
          <i className="fas fa-print"></i>
          Print List
        </button>
      </div>

      {/* Statistics Cards */}
      <div style={{ marginBottom: '12px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <div 
          className="stat-card" 
          onClick={() => setMovementTypeFilter('all')}
          style={{ 
            minWidth: '120px', 
            padding: '10px 12px', 
            background: movementTypeFilter === 'all' ? '#e3f2fd' : '#f8f9fa', 
            borderRadius: '6px', 
            flex: '1 1 auto',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            border: movementTypeFilter === 'all' ? '2px solid #0A4D68' : '2px solid transparent',
            boxShadow: movementTypeFilter === 'all' ? '0 2px 8px rgba(10, 77, 104, 0.2)' : 'none'
          }}
          onMouseEnter={(e) => {
            if (movementTypeFilter !== 'all') {
              e.currentTarget.style.background = '#e9ecef';
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
            }
          }}
          onMouseLeave={(e) => {
            if (movementTypeFilter !== 'all') {
              e.currentTarget.style.background = '#f8f9fa';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = 'none';
            }
          }}
        >
          <h4 style={{ margin: '0 0 4px 0', fontSize: '12px', color: '#666', fontWeight: '500' }}>Total Logs</h4>
          <span style={{ fontSize: '20px', fontWeight: 'bold', color: '#0A4D68' }}>{stats.total}</span>
        </div>
        <div 
          className="stat-card" 
          onClick={() => setMovementTypeFilter('arrival')}
          style={{ 
            minWidth: '120px', 
            padding: '10px 12px', 
            background: movementTypeFilter === 'arrival' ? '#c8e6c9' : '#d4edda', 
            borderRadius: '6px', 
            flex: '1 1 auto',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            border: movementTypeFilter === 'arrival' ? '2px solid #28a745' : '2px solid transparent',
            boxShadow: movementTypeFilter === 'arrival' ? '0 2px 8px rgba(40, 167, 69, 0.2)' : 'none'
          }}
          onMouseEnter={(e) => {
            if (movementTypeFilter !== 'arrival') {
              e.currentTarget.style.background = '#c3e6cb';
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(40, 167, 69, 0.2)';
            }
          }}
          onMouseLeave={(e) => {
            if (movementTypeFilter !== 'arrival') {
              e.currentTarget.style.background = '#d4edda';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = 'none';
            }
          }}
        >
          <h4 style={{ margin: '0 0 4px 0', fontSize: '12px', color: '#666', fontWeight: '500' }}>Arrivals</h4>
          <span style={{ fontSize: '20px', fontWeight: 'bold', color: '#28a745' }}>{stats.arrivals}</span>
        </div>
        <div 
          className="stat-card" 
          onClick={() => setMovementTypeFilter('departure')}
          style={{ 
            minWidth: '120px', 
            padding: '10px 12px', 
            background: movementTypeFilter === 'departure' ? '#ffe082' : '#fff3cd', 
            borderRadius: '6px', 
            flex: '1 1 auto',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            border: movementTypeFilter === 'departure' ? '2px solid #ffc107' : '2px solid transparent',
            boxShadow: movementTypeFilter === 'departure' ? '0 2px 8px rgba(255, 193, 7, 0.2)' : 'none'
          }}
          onMouseEnter={(e) => {
            if (movementTypeFilter !== 'departure') {
              e.currentTarget.style.background = '#ffe082';
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(255, 193, 7, 0.2)';
            }
          }}
          onMouseLeave={(e) => {
            if (movementTypeFilter !== 'departure') {
              e.currentTarget.style.background = '#fff3cd';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = 'none';
            }
          }}
        >
          <h4 style={{ margin: '0 0 4px 0', fontSize: '12px', color: '#666', fontWeight: '500' }}>Departures</h4>
          <span style={{ fontSize: '20px', fontWeight: 'bold', color: '#ffc107' }}>{stats.departures}</span>
        </div>
      </div>

      {/* Search and Filter Section */}
      <div className="enhanced-filter-controls" style={{ padding: '12px 16px', marginBottom: '12px' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Search Bar */}
          <div className="search-group" style={{ flex: '1 1 300px', minWidth: '250px' }}>
            <i className="fas fa-search"></i>
            <input
              type="text"
              placeholder="Search vessels, ports, captain, company, or user..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
              style={{ padding: '8px 12px 8px 36px', fontSize: '13px' }}
            />
          </div>

          {/* Movement Type Filter */}
          <div className="filter-group" style={{ margin: 0 }}>
            <label style={{ fontSize: '12px', marginRight: '6px' }}>Type:</label>
            <select
              value={movementTypeFilter}
              onChange={(e) => setMovementTypeFilter(e.target.value)}
              className="filter-select"
              style={{ padding: '8px 10px', fontSize: '13px' }}
            >
              <option value="all">All Movements</option>
              <option value="arrival">Arrivals Only</option>
              <option value="departure">Departures Only</option>
            </select>
          </div>

          {/* Date Filter */}
          <div className="date-filter-group" style={{ margin: 0 }}>
            <label style={{ fontSize: '12px', marginRight: '6px' }}>Date:</label>
            <div className="date-inputs" style={{ gap: '6px' }}>
              <input
                type="date"
                value={dateFilter.startDate}
                onChange={(e) => setDateFilter(prev => ({ ...prev, startDate: e.target.value }))}
                placeholder="Start Date"
                className="date-input"
                style={{ padding: '8px', fontSize: '13px' }}
              />
              <span className="date-separator" style={{ fontSize: '12px' }}>to</span>
              <input
                type="date"
                value={dateFilter.endDate}
                onChange={(e) => setDateFilter(prev => ({ ...prev, endDate: e.target.value }))}
                placeholder="End Date"
                className="date-input"
                style={{ padding: '8px', fontSize: '13px' }}
              />
              {(dateFilter.startDate || dateFilter.endDate) && (
                <button
                  className="clear-date-filter"
                  onClick={() => setDateFilter({ startDate: '', endDate: '' })}
                  title="Clear date filter"
                  style={{ padding: '6px 8px' }}
                >
                  <i className="fas fa-times"></i>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Results Summary */}
      <div style={{ padding: '8px 12px', background: '#f8f9fa', borderRadius: '6px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <span style={{ color: '#666', fontSize: '12px' }}>
          Showing {startIndex + 1}-{Math.min(endIndex, filteredLogs.length)} of {filteredLogs.length} logs
          {filteredLogs.length !== logs.length && ` (${logs.length} total)`}
        </span>
        {lastRefreshed && (
          <span style={{ color: '#6c757d', fontSize: '11px', fontStyle: 'italic' }}>
            <i className="fas fa-clock" style={{ marginRight: '4px' }}></i>
            Last refreshed: {lastRefreshed.toLocaleTimeString()}
          </span>
        )}
      </div>

      {/* Table Section */}
      <div className="table-container">
        {paginatedLogs.length > 0 ? (
          <div className="table-wrapper">
            <table className="departure-log-table" style={{ fontSize: '13px' }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '140px' }}>Date & Time</th>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '180px' }}>Vessel Name</th>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '150px' }}>Shipping Company</th>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '120px' }}>Captain</th>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '100px' }}>Last Port</th>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '100px' }}>Next Port</th>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '160px', backgroundColor: '#e3f2fd', color: '#0d47a1' }}>
                  <i className="fas fa-arrow-down" style={{ marginRight: '6px' }}></i>ATA
                </th>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '160px', backgroundColor: '#fff3cd', color: '#856404' }}>
                  <i className="fas fa-arrow-up" style={{ marginRight: '6px' }}></i>ETD
                </th>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '100px' }}>Passengers</th>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '80px' }}>Crew</th>
                <th style={{ padding: '12px 10px', fontSize: '12px', minWidth: '120px', position: 'sticky', right: 0, background: 'linear-gradient(135deg, #0A2647, #2E8BC0)', zIndex: 11 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedLogs.map((log) => {
                return (
                  <tr key={log.id}>
                    <td className="date-cell" style={{ padding: '10px', whiteSpace: 'nowrap', fontSize: '12px' }}>
                      {formatDate(log.createdAt)}
                    </td>
                    <td className="vessel-name-cell" style={{ padding: '10px' }}>
                      <strong style={{ display: 'block', marginBottom: '4px', color: '#2c3e50' }}>{log.vesselName || 'N/A'}</strong>
                      {log.grossTonnage && (
                        <span className="tonnage-info" style={{ fontSize: '11px', color: '#6c757d' }}>
                          {log.grossTonnage} GT / {log.netTonnage || 'N/A'} NT
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '10px' }}>{log.shippingCompany || 'N/A'}</td>
                    <td style={{ padding: '10px' }}>{log.captainName || 'N/A'}</td>
                    <td style={{ padding: '10px' }}>{log.lastPort || 'N/A'}</td>
                    <td style={{ padding: '10px' }}>{log.nextPort || 'N/A'}</td>
                    <td 
                      className="ata-cell" 
                      style={{ 
                        padding: '10px', 
                        whiteSpace: 'nowrap', 
                        fontSize: '12px',
                        backgroundColor: '#e3f2fd',
                        fontWeight: '500',
                        color: '#0d47a1'
                      }}
                    >
                      {log.ata ? formatDate(log.ata) : 'N/A'}
                    </td>
                    <td 
                      className="etd-cell" 
                      style={{ 
                        padding: '10px', 
                        whiteSpace: 'nowrap', 
                        fontSize: '12px',
                        backgroundColor: '#fff3cd',
                        fontWeight: '500',
                        color: '#856404'
                      }}
                    >
                      {log.etd ? formatDate(log.etd) : 'N/A'}
                    </td>
                    <td style={{ padding: '10px' }}>
                      <span className={log.numberOfPassengers?.toLowerCase() === 'nil' ? 'nil-text' : ''}>
                        {log.numberOfPassengers || 'N/A'}
                      </span>
                    </td>
                    <td style={{ padding: '10px' }}>{log.numberOfCrew || 'N/A'}</td>
                    <td style={{ 
                      padding: '10px', 
                      position: 'sticky', 
                      right: 0, 
                      backgroundColor: 'white',
                      zIndex: 10,
                      boxShadow: '-2px 0 4px rgba(0, 0, 0, 0.1)'
                    }}>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', justifyContent: 'center' }}>
                        <button
                          className="btn-view-details"
                          title="View Details"
                          onClick={() => {
                            setSelectedLog(log);
                            setShowDetailModal(true);
                          }}
                          style={{
                            padding: '8px',
                            border: '1px solid #0A4D68',
                            borderRadius: '6px',
                            backgroundColor: '#0A4D68',
                            color: 'white',
                            cursor: 'pointer',
                            fontSize: '14px',
                            transition: 'all 0.2s ease',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '36px',
                            height: '36px'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#088395';
                            e.currentTarget.style.transform = 'translateY(-1px)';
                            e.currentTarget.style.boxShadow = '0 2px 4px rgba(10, 77, 104, 0.3)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = '#0A4D68';
                            e.currentTarget.style.transform = 'translateY(0)';
                            e.currentTarget.style.boxShadow = 'none';
                          }}
                        >
                          <i className="fas fa-eye"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        ) : (
          <div className="no-logs">
            <i className="fas fa-clipboard-list"></i>
            <h3>No logs found</h3>
            <p>
              {(searchTerm || dateFilter.startDate || dateFilter.endDate || movementTypeFilter !== 'all')
                ? 'Try adjusting your search or filter criteria'
                : 'No departure or arrival logs have been submitted yet.'}
            </p>
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      {filteredLogs.length > 0 && totalPages > 1 && (
        <div className="pagination-controls" style={{ padding: '12px', marginTop: '12px' }}>
          <button
            className="pagination-btn"
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            title="Previous page"
          >
            <i className="fas fa-chevron-left"></i>
            Previous
          </button>
          
          <div className="pagination-info">
            <span>Page {currentPage} of {totalPages}</span>
          </div>
          
          {totalPages > 1 && (
            <div className="pagination-numbers">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => {
                // Show first page, last page, current page, and pages around current
                if (
                  pageNum === 1 ||
                  pageNum === totalPages ||
                  (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                ) {
                  return (
                    <button
                      key={pageNum}
                      className={`pagination-number ${currentPage === pageNum ? 'active' : ''}`}
                      onClick={() => setCurrentPage(pageNum)}
                    >
                      {pageNum}
                    </button>
                  );
                } else if (
                  pageNum === currentPage - 2 ||
                  pageNum === currentPage + 2
                ) {
                  return <span key={pageNum} className="pagination-ellipsis">...</span>;
                }
                return null;
              })}
            </div>
          )}
          
          <button
            className="pagination-btn"
            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages}
            title="Next page"
          >
            Next
            <i className="fas fa-chevron-right"></i>
          </button>
        </div>
      )}

      {/* Detail Modal */}
      {showDetailModal && selectedLog && (
        <div 
          className="modal-overlay" 
          onClick={(e) => {
            if (e.target.classList.contains('modal-overlay')) {
              setShowDetailModal(false);
              setSelectedLog(null);
            }
          }}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
        >
          <div 
            className="review-modal"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'white',
              borderRadius: '12px',
              width: '95%',
              maxWidth: '900px',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
            }}
          >
            <div className="modal-header" style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '20px 30px',
              borderBottom: '1px solid #e9ecef',
              background: '#f8f9fa',
              borderRadius: '12px 12px 0 0'
            }}>
              <h2 style={{ margin: 0, color: '#2c3e50', fontSize: '24px' }}>
                Vessel Departure & Arrival Log Details
              </h2>
              <button 
                className="modal-close"
                onClick={() => {
                  setShowDetailModal(false);
                  setSelectedLog(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '24px',
                  color: '#6c757d',
                  cursor: 'pointer',
                  padding: '5px',
                  borderRadius: '50%',
                  transition: 'background 0.2s ease',
                  width: '36px',
                  height: '36px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#e9ecef';
                  e.currentTarget.style.color = '#2c3e50';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'none';
                  e.currentTarget.style.color = '#6c757d';
                }}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="modal-content" style={{ padding: '30px' }}>
              {/* Vessel Header Card */}
              <div style={{
                background: 'linear-gradient(135deg, #0A4D68 0%, #088395 100%)',
                color: 'white',
                padding: '24px',
                borderRadius: '12px',
                marginBottom: '24px'
              }}>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '28px', fontWeight: '700' }}>
                  {selectedLog.vesselName || 'N/A'}
                </h3>
                {selectedLog.grossTonnage && (
                  <div style={{ fontSize: '16px', opacity: 0.9, marginBottom: '12px' }}>
                    {selectedLog.grossTonnage} GT / {selectedLog.netTonnage || 'N/A'} NT
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', opacity: 0.9 }}>
                  <i className="fas fa-calendar-alt"></i>
                  <span>Submitted: {formatDate(selectedLog.createdAt)}</span>
                </div>
              </div>

              {/* Details Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '20px',
                marginBottom: '24px'
              }}>
                {/* Left Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Shipping Company
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.shippingCompany || 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Last Port
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.lastPort || 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: '#e3f2fd',
                    border: '2px solid #0d47a1',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#0d47a1', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      <i className="fas fa-arrow-down" style={{ marginRight: '6px' }}></i>
                      ATA (Actual Time of Arrival)
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '600', color: '#0d47a1' }}>
                      {selectedLog.ata ? formatDate(selectedLog.ata) : 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Passengers
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.numberOfPassengers || 'N/A'}
                    </div>
                  </div>
                </div>

                {/* Right Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Captain
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.captainName || 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Next Port
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.nextPort || 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: '#fff3cd',
                    border: '2px solid #856404',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#856404', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      <i className="fas fa-arrow-up" style={{ marginRight: '6px' }}></i>
                      ETD (Estimated Time of Departure)
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '600', color: '#856404' }}>
                      {selectedLog.etd ? formatDate(selectedLog.etd) : 'N/A'}
                    </div>
                  </div>

                  <div style={{
                    background: 'white',
                    border: '1px solid #e9ecef',
                    borderRadius: '8px',
                    padding: '16px'
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                      Crew
                    </label>
                    <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                      {selectedLog.numberOfCrew || 'N/A'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Cargo Information */}
              {(selectedLog.rollingCargo || selectedLog.cargoOnboard) && (
                <div style={{
                  background: '#f8f9fa',
                  border: '1px solid #e9ecef',
                  borderRadius: '8px',
                  padding: '20px',
                  marginBottom: '24px'
                }}>
                  <h4 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: '600', color: '#2c3e50' }}>
                    Cargo Information
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
                    {selectedLog.rollingCargo && (
                      <div>
                        <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                          Rolling Cargo Onboard
                        </label>
                        <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                          {selectedLog.rollingCargo}
                        </div>
                      </div>
                    )}
                    {selectedLog.cargoOnboard && (
                      <div>
                        <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                          Cargo Onboard
                        </label>
                        <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                          {selectedLog.cargoOnboard}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Clearing Officer & Submitted By */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '20px',
                marginBottom: '24px'
              }}>
                <div style={{
                  background: 'white',
                  border: '1px solid #e9ecef',
                  borderRadius: '8px',
                  padding: '16px'
                }}>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                    Clearing Officer
                  </label>
                  <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50', marginBottom: '8px' }}>
                    {selectedLog.clearingOfficerName || 'N/A'}
                  </div>
                  {selectedLog.clearingOfficerContact && (
                    <div style={{ fontSize: '14px', color: '#6c757d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fas fa-phone"></i>
                      {selectedLog.clearingOfficerContact}
                    </div>
                  )}
                </div>

                <div style={{
                  background: 'white',
                  border: '1px solid #e9ecef',
                  borderRadius: '8px',
                  padding: '16px'
                }}>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px' }}>
                    Submitted By
                  </label>
                  <div style={{ fontSize: '16px', fontWeight: '500', color: '#2c3e50' }}>
                    {selectedLog.userName || 'N/A'}
                  </div>
                </div>
              </div>

              {/* Movement Type Badge */}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 16px',
                  borderRadius: '20px',
                  fontSize: '14px',
                  fontWeight: '600',
                  backgroundColor: selectedLog.movementType === 'departure' ? '#fff3cd' : '#d4edda',
                  color: selectedLog.movementType === 'departure' ? '#856404' : '#155724',
                  border: `2px solid ${selectedLog.movementType === 'departure' ? '#ffc107' : '#28a745'}`
                }}>
                  <i className={`fas fa-${selectedLog.movementType === 'departure' ? 'ship' : 'anchor'}`}></i>
                  {selectedLog.movementType === 'departure' ? 'Departure' : 'Arrival'}
                </span>
              </div>
            </div>

            <div style={{
              padding: '20px 30px',
              borderTop: '1px solid #e9ecef',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#f8f9fa',
              borderRadius: '0 0 12px 12px'
            }}>
              <button
                onClick={() => handlePrint(selectedLog)}
                style={{
                  padding: '10px 24px',
                  border: '2px solid #0A4D68',
                  borderRadius: '6px',
                  backgroundColor: 'white',
                  color: '#0A4D68',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '14px',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#0A4D68';
                  e.currentTarget.style.color = 'white';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'white';
                  e.currentTarget.style.color = '#0A4D68';
                  e.currentTarget.style.transform = 'translateY(0)';
                }}
              >
                <i className="fas fa-print"></i>
                Print / Export
              </button>
              <button
                onClick={() => {
                  setShowDetailModal(false);
                  setSelectedLog(null);
                }}
                style={{
                  padding: '10px 24px',
                  border: 'none',
                  borderRadius: '6px',
                  backgroundColor: '#0A4D68',
                  color: 'white',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '14px',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#088395';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#0A4D68';
                  e.currentTarget.style.transform = 'translateY(0)';
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDepartureLog;

