/**
 * Utility functions for calculating certificate expiry information
 * 
 * EXPIRY CALCULATION LOGIC:
 * - Formula: Date Today - Date of Expiration
 * - Positive values = Days/Months/Years remaining until expiry
 * - Negative values = Days/Months/Years since expiry (certificate expired)
 * - Zero values = Certificate expires today
 */

/**
 * Calculate time until expiry (Date Today - Date of Expiration) - MATCHING EXCEL SHEET METHOD
 * @param {string|Date} expiryDate - The expiry date to calculate from
 * @returns {Object} Object containing days, months, years, and status
 */
export const calculateTimeUntilExpiry = (expiryDate) => {
  console.log('=== EXCEL SHEET CALCULATION METHOD ===');
  console.log('calculateTimeUntilExpiry called with:', expiryDate);
  
  if (!expiryDate) {
    console.log('No expiry date provided, returning zeros');
    return { days: 0, months: 0, years: 0, status: 'NOT SET' };
  }
  
  const today = new Date();
  let expiry;
  
  // Handle different date formats
  if (typeof expiryDate === 'string') {
    // Try to parse the date string - handle both DD/MM/YYYY (mobile app) and MM/DD/YYYY formats
    if (expiryDate.includes('/')) {
      const parts = expiryDate.split('/');
      if (parts.length === 3) {
        const [first, second, year] = parts;
        // Determine format: if first part > 12, it's DD/MM/YYYY (mobile format)
        // Otherwise, try to detect: if second part > 12, it's MM/DD/YYYY
        if (parseInt(first) > 12) {
          // DD/MM/YYYY format (mobile app format)
          const day = parseInt(first);
          const month = parseInt(second);
          expiry = new Date(year, month - 1, day); // month is 0-indexed
        } else if (parseInt(second) > 12) {
          // MM/DD/YYYY format (US format)
          const month = parseInt(first);
          const day = parseInt(second);
          expiry = new Date(year, month - 1, day); // month is 0-indexed
        } else {
          // Ambiguous case - assume DD/MM/YYYY (mobile format) as default
          const day = parseInt(first);
          const month = parseInt(second);
          expiry = new Date(year, month - 1, day); // month is 0-indexed
        }
      } else {
        expiry = new Date(expiryDate);
      }
    } else {
      expiry = new Date(expiryDate);
    }
  } else {
    expiry = new Date(expiryDate);
  }
  
  console.log('Original dates:', {
    today: today.toString(),
    expiry: expiry.toString(),
    expiryDate: expiryDate,
    expiryIsValid: !isNaN(expiry.getTime())
  });
  
  // Check if the date is valid
  if (isNaN(expiry.getTime())) {
    console.error('Invalid expiry date:', expiryDate);
    return { days: 0, months: 0, years: 0, status: 'INVALID DATE' };
  }
  
  // Reset time to start of day for accurate calculation
  today.setHours(0, 0, 0, 0);
  expiry.setHours(0, 0, 0, 0);
  
  // Calculate total days difference (like Excel: B51-TODAY())
  const diffTime = expiry.getTime() - today.getTime();
  const totalDays = Math.round(diffTime / (1000 * 60 * 60 * 24)); // Use Math.round for more accurate calculation
  
  console.log('Total days difference:', totalDays);
  
  if (totalDays < 0) {
    // Certificate has expired (negative values)
    const absDays = Math.abs(totalDays);
    const years = Math.round(absDays / 365);
    const months = Math.round(absDays / 30);
    const days = absDays;
    
    const result = { days: -days, months: -months, years: -years, status: 'EXPIRED' };
    console.log('Certificate expired:', result);
    return result;
  } else if (totalDays === 0) {
    // Certificate expires today
    return { days: 0, months: 0, years: 0, status: 'EXPIRES TODAY' };
  } else if (totalDays <= 30) {
    // Certificate expires within 30 days
    const years = Math.round(totalDays / 365);
    const months = Math.round(totalDays / 30);
    const days = totalDays;
    
    const result = { days, months, years, status: 'EXPIRING SOON' };
    console.log('Certificate expiring soon:', result);
    return result;
  } else if (totalDays <= 90) {
    // Certificate expires within 90 days
    const years = Math.round(totalDays / 365);
    const months = Math.round(totalDays / 30);
    const days = totalDays;
    
    const result = { days, months, years, status: 'VALID (WARNING)' };
    console.log('Certificate valid with warning:', result);
    return result;
  } else {
    // Certificate is still valid (positive values)
    // Using Excel method: divide total days by 30 for months, by 365 for years
    // Excel uses standard rounding (not Math.floor), so we'll use Math.round
    const years = Math.round(totalDays / 365);
    const months = Math.round(totalDays / 30);
    const days = totalDays;
    
    const result = { days, months, years, status: 'VALID' };
    console.log('=== EXCEL METHOD RESULT ===', { 
      today: today.toISOString(), 
      expiry: expiry.toISOString(), 
      totalDays,
      result 
    });
    
    return result;
  }
};

/**
 * Format expiry information for display
 * @param {Object} expiryInfo - The expiry information object from calculateTimeUntilExpiry
 * @returns {Object} Formatted display information
 */
export const formatExpiryDisplay = (expiryInfo) => {
  if (!expiryInfo) {
    return {
      displayText: 'No expiry date',
      cssClass: 'no-expiry',
      statusColor: 'gray'
    };
  }

  const { days, months, years, status } = expiryInfo;
  
  let displayText = '';
  let cssClass = '';
  let statusColor = '';

  if (status === 'EXPIRED') {
    displayText = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} overdue`;
    cssClass = 'expired';
    statusColor = 'red';
  } else if (status === 'EXPIRES TODAY') {
    displayText = 'Expires today';
    cssClass = 'expires-today';
    statusColor = 'orange';
  } else if (status === 'EXPIRING SOON') {
    displayText = `${days} ${days === 1 ? 'day' : 'days'} remaining`;
    cssClass = 'expiring-soon';
    statusColor = 'orange';
  } else if (status === 'VALID (WARNING)') {
    displayText = `${days} ${days === 1 ? 'day' : 'days'} remaining`;
    cssClass = 'valid-warning';
    statusColor = 'yellow';
  } else if (status === 'VALID') {
    displayText = `${days} ${days === 1 ? 'day' : 'days'} remaining`;
    cssClass = 'valid';
    statusColor = 'green';
  } else {
    displayText = 'No expiry date';
    cssClass = 'no-expiry';
    statusColor = 'gray';
  }

  return {
    displayText,
    cssClass,
    statusColor,
    days,
    months,
    years,
    status
  };
};
