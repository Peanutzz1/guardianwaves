import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { collection, query, getDocs, orderBy } from 'firebase/firestore';
import '../styles/admin-analytics.css';

const AdminAnalytics = () => {
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState({
    totalSubmissions: 0,
    approvedCount: 0,
    rejectedCount: 0,
    pendingCount: 0,
    approvalRate: 0,
    rejectionRate: 0,
    commonRejectionReasons: [],
    certificateValidationStats: {
      totalValidations: 0,
      successfulValidations: 0,
      failedValidations: 0,
      successRate: 0
    },
    recentActivity: []
  });
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('30'); // days

  useEffect(() => {
    if (user) {
      fetchAnalytics();
    }
  }, [user, timeRange]);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      
      // Calculate date range
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(timeRange));

      console.log('Fetching analytics data...', { startDate, endDate, timeRange });

      // Fetch all vessel submissions - try without orderBy first
      const vesselsRef = collection(db, 'vessels');
      let snapshot;
      
      try {
        // Try with orderBy first - use 'submittedAt' field like AdminReview
        const q = query(vesselsRef, orderBy('submittedAt', 'desc'));
        snapshot = await getDocs(q);
        console.log('Successfully fetched with orderBy');
      } catch (orderByError) {
        console.log('orderBy failed, trying without:', orderByError);
        // Fallback without orderBy
        snapshot = await getDocs(vesselsRef);
      }
      
      const submissions = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      console.log('Total submissions fetched:', submissions.length);
      console.log('Sample submission:', submissions[0]);

      // Filter by date range - be more flexible with date fields
      const filteredSubmissions = submissions.filter(submission => {
        // Try different possible date field names
        let submissionDate = null;
        
        if (submission.submittedAt) {
          submissionDate = submission.submittedAt.toDate ? submission.submittedAt.toDate() : new Date(submission.submittedAt);
        } else if (submission.submissionDate) {
          submissionDate = submission.submissionDate.toDate ? submission.submissionDate.toDate() : new Date(submission.submissionDate);
        } else if (submission.createdAt) {
          submissionDate = submission.createdAt.toDate ? submission.createdAt.toDate() : new Date(submission.createdAt);
        } else if (submission.timestamp) {
          submissionDate = submission.timestamp.toDate ? submission.timestamp.toDate() : new Date(submission.timestamp);
        }
        
        // If no date found, include it anyway for now
        if (!submissionDate) {
          console.log('No date found for submission:', submission.id, Object.keys(submission));
          return true; // Include it for now
        }
        
        return submissionDate >= startDate;
      });

      console.log('Filtered submissions:', filteredSubmissions.length);
      console.log('Date filtering stats:', {
        total: submissions.length,
        filtered: filteredSubmissions.length,
        startDate: startDate.toISOString()
      });

      // Calculate basic stats
      const totalSubmissions = filteredSubmissions.length;
      const approvedCount = filteredSubmissions.filter(s => s.submissionStatus === 'approved').length;
      const rejectedCount = filteredSubmissions.filter(s => s.submissionStatus === 'declined').length;
      const pendingCount = filteredSubmissions.filter(s => s.submissionStatus === 'pending').length;

      console.log('Status counts:', {
        total: totalSubmissions,
        approved: approvedCount,
        rejected: rejectedCount,
        pending: pendingCount
      });

      // Debug: show all unique statuses
      const uniqueStatuses = [...new Set(filteredSubmissions.map(s => s.submissionStatus))];
      console.log('Unique submission statuses found:', uniqueStatuses);

      const approvalRate = totalSubmissions > 0 ? (approvedCount / totalSubmissions * 100) : 0;
      const rejectionRate = totalSubmissions > 0 ? (rejectedCount / totalSubmissions * 100) : 0;

      // Analyze rejection reasons
      const rejectionReasons = {};
      filteredSubmissions
        .filter(s => s.submissionStatus === 'declined' && s.reviewComments)
        .forEach(submission => {
          const reason = submission.reviewComments.toLowerCase();
          // Simple keyword matching for common reasons
          if (reason.includes('document') || reason.includes('certificate')) {
            rejectionReasons['Incomplete Documentation'] = (rejectionReasons['Incomplete Documentation'] || 0) + 1;
          } else if (reason.includes('certificate') || reason.includes('expired') || reason.includes('invalid')) {
            rejectionReasons['Certificate Issues'] = (rejectionReasons['Certificate Issues'] || 0) + 1;
          } else if (reason.includes('information') || reason.includes('missing') || reason.includes('incomplete')) {
            rejectionReasons['Missing Information'] = (rejectionReasons['Missing Information'] || 0) + 1;
          } else if (reason.includes('quality') || reason.includes('unclear') || reason.includes('resolution')) {
            rejectionReasons['Poor Document Quality'] = (rejectionReasons['Poor Document Quality'] || 0) + 1;
          } else {
            rejectionReasons['Other'] = (rejectionReasons['Other'] || 0) + 1;
          }
        });

      const commonRejectionReasons = Object.entries(rejectionReasons)
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      // Certificate validation stats (simplified - would need actual validation data)
      const certificateValidationStats = {
        totalValidations: filteredSubmissions.length,
        successfulValidations: approvedCount,
        failedValidations: rejectedCount,
        successRate: totalSubmissions > 0 ? (approvedCount / totalSubmissions * 100) : 0
      };

      // Recent activity (last 10 submissions)
      const recentActivity = filteredSubmissions.slice(0, 10).map(submission => ({
        id: submission.id,
        vesselName: submission.vesselName || 'Unknown Vessel',
        status: submission.submissionStatus,
        date: submission.submittedAt?.toDate ? submission.submittedAt.toDate() : 
              submission.submissionDate?.toDate ? submission.submissionDate.toDate() :
              submission.createdAt?.toDate ? submission.createdAt.toDate() :
              submission.timestamp?.toDate ? submission.timestamp.toDate() : null,
        reviewer: submission.reviewedBy || 'Unknown'
      }));

      setAnalytics({
        totalSubmissions,
        approvedCount,
        rejectedCount,
        pendingCount,
        approvalRate,
        rejectionRate,
        commonRejectionReasons,
        certificateValidationStats,
        recentActivity
      });

    } catch (error) {
      console.error('Error fetching analytics:', error);
      console.error('Error details:', {
        message: error.message,
        code: error.code,
        stack: error.stack
      });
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
      <div className="analytics-header">
        <h2>Review Analytics</h2>
        <div className="time-range-selector">
          <label htmlFor="timeRange">Time Range:</label>
          <select 
            id="timeRange" 
            value={timeRange} 
            onChange={(e) => setTimeRange(e.target.value)}
            className="time-range-select"
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last year</option>
          </select>
        </div>
      </div>

      <div className="analytics-grid">
        {/* Overview Stats */}
        <div className="analytics-card overview-stats">
          <h3>Overview</h3>
          <div className="stats-grid">
            <div className="stat-item">
              <div className="stat-number">{analytics.totalSubmissions}</div>
              <div className="stat-label">Total Submissions</div>
            </div>
            <div className="stat-item approved">
              <div className="stat-number">{analytics.approvedCount}</div>
              <div className="stat-label">Approved</div>
            </div>
            <div className="stat-item rejected">
              <div className="stat-number">{analytics.rejectedCount}</div>
              <div className="stat-label">Rejected</div>
            </div>
            <div className="stat-item pending">
              <div className="stat-number">{analytics.pendingCount}</div>
              <div className="stat-label">Pending</div>
            </div>
          </div>
        </div>

        {/* Approval vs Rejection Rates */}
        <div className="analytics-card rates-card">
          <h3>Approval vs Rejection Rates</h3>
          <div className="rates-container">
            <div className="rate-bar">
              <div className="rate-label">
                <span>Approval Rate</span>
                <span className="rate-percentage">{analytics.approvalRate.toFixed(1)}%</span>
              </div>
              <div className="progress-bar">
                <div 
                  className="progress-fill approved" 
                  style={{ width: `${analytics.approvalRate}%` }}
                ></div>
              </div>
            </div>
            <div className="rate-bar">
              <div className="rate-label">
                <span>Rejection Rate</span>
                <span className="rate-percentage">{analytics.rejectionRate.toFixed(1)}%</span>
              </div>
              <div className="progress-bar">
                <div 
                  className="progress-fill rejected" 
                  style={{ width: `${analytics.rejectionRate}%` }}
                ></div>
              </div>
            </div>
          </div>
        </div>

        {/* Common Rejection Reasons */}
        <div className="analytics-card rejection-reasons">
          <h3>Common Rejection Reasons</h3>
          {analytics.commonRejectionReasons.length > 0 ? (
            <div className="reasons-list">
              {analytics.commonRejectionReasons.map((reason, index) => (
                <div key={index} className="reason-item">
                  <div className="reason-text">{reason.reason}</div>
                  <div className="reason-count">{reason.count}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="no-data">No rejection data available</div>
          )}
        </div>

        {/* Certificate Validation Stats */}
        <div className="analytics-card certificate-stats">
          <h3>Certificate Validation</h3>
          <div className="cert-stats">
            <div className="cert-stat-item">
              <div className="cert-stat-number">{analytics.certificateValidationStats.successRate.toFixed(1)}%</div>
              <div className="cert-stat-label">Success Rate</div>
            </div>
            <div className="cert-stat-item">
              <div className="cert-stat-number">{analytics.certificateValidationStats.successfulValidations}</div>
              <div className="cert-stat-label">Successful</div>
            </div>
            <div className="cert-stat-item">
              <div className="cert-stat-number">{analytics.certificateValidationStats.failedValidations}</div>
              <div className="cert-stat-label">Failed</div>
            </div>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="analytics-card recent-activity">
          <h3>Recent Activity</h3>
          <div className="activity-list">
            {analytics.recentActivity.map((activity, index) => (
              <div key={index} className="activity-item">
                <div className="activity-info">
                  <div className="activity-vessel">{activity.vesselName}</div>
                  <div className="activity-date">
                    {activity.date ? activity.date.toLocaleDateString() : 'Unknown date'}
                  </div>
                </div>
                <div className={`activity-status ${activity.status}`}>
                  {activity.status}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminAnalytics;
