// Official Number validation - Enhanced
// Accepts any combination of digits and hyphens, no length restriction
export const validateIMONumber = (value) => {
  if (!value || value.trim() === '') {
    return { valid: false, error: 'Official number is required' };
  }
  
  // Allow "NA" or "N.A" or "N.A." for vessels without official numbers (case-insensitive)
  const officialUpper = value.trim().toUpperCase();
  if (officialUpper === 'NA' || officialUpper === 'N.A' || officialUpper === 'N.A.') {
    return { valid: true };
  }
  
  // Allow digits and hyphens only, no length restriction
  // Remove leading/trailing whitespace for validation
  const trimmedValue = value.trim();
  if (!/^[0-9\-]+$/.test(trimmedValue)) {
    return { valid: false, error: "Official number can only contain numbers and hyphens (-)" };
  }
  
  return { valid: true };
};

// Contact number validation - Enhanced with Philippine format validation
export const validateContactNumber = (value) => {
  if (!value || value.trim() === '' || value.trim() === '+63') {
    return { valid: false, error: 'Contact number is required' };
  }
  
  // Remove all non-digit characters including spaces for validation
  let contactDigits = value.replace(/\D/g, '');
  
  // Option 1: +63 followed by 10 digits (e.g., +63 9XX XXX XXXX)
  if (contactDigits.startsWith('63') && contactDigits.length === 12) {
    const phoneNumber = contactDigits.slice(2);
    if (phoneNumber.startsWith('9') && phoneNumber.length === 10) {
      return { valid: true };
    }
  }
  // Option 2: 10 digits starting with 9 (e.g., 9XX XXX XXXX)
  else if (contactDigits.length === 10 && contactDigits.startsWith('9')) {
    return { valid: true };
  }
  // Option 3: 11 digits starting with 0 (local format, e.g., 09XX XXX XXXX)
  else if (contactDigits.length === 11 && contactDigits.startsWith('0')) {
    const withoutZero = contactDigits.slice(1);
    if (withoutZero.startsWith('9') && withoutZero.length === 10) {
      return { valid: true, autoFormatted: '63' + withoutZero };
    }
  }
  
  // Provide specific error messages based on the issue
  if (contactDigits.startsWith('63')) {
    return { valid: false, error: 'Invalid format. Philippine numbers must be +63 9XX XXX XXXX (12 digits total)' };
  } else if (contactDigits.length < 10) {
    return { valid: false, error: 'Contact number is too short. Need 10 digits starting with 9, or 11 digits starting with 0' };
  } else if (contactDigits.length > 12) {
    return { valid: false, error: 'Contact number is too long. Maximum 12 digits (including +63)' };
  } else if (!contactDigits.startsWith('9') && !contactDigits.startsWith('0')) {
    return { valid: false, error: 'Philippine mobile numbers must start with 9 or 0' };
  } else {
    return { valid: false, error: 'Invalid contact number format. Use +63 9XX XXX XXXX, 9XX XXX XXXX, or 09XX XXX XXXX' };
  }
};

// Handle Official Number input - allows digits and hyphens
export const handleIMOInput = (e) => {
  // Get the current value and selection
  let value = e.target.value;
  
  // Allow only digits and hyphens
  value = value.replace(/[^0-9\-]/g, '');
  
  return {
    target: {
      name: 'imoNumber',
      value
    }
  };
};

// Handle contact number input
export const handleContactInput = (e) => {
  // Get the current value
  let value = e.target.value;
  
  // Remove any non-numeric characters
  let numbers = value.replace(/\D/g, '');
  
  // Limit to 13 digits (63 + 10 digits)
  numbers = numbers.slice(0, 13);
  
  // Format the number with +63 prefix and proper spacing
  let formatted = '+63';
  if (numbers.length > 2) {
    const numberPart = numbers.slice(2);
    if (numberPart.length <= 3) {
      formatted += ` ${numberPart}`;
    } else if (numberPart.length <= 6) {
      formatted += ` ${numberPart.slice(0, 3)} ${numberPart.slice(3)}`;
    } else {
      formatted += ` ${numberPart.slice(0, 3)} ${numberPart.slice(3, 6)} ${numberPart.slice(6)}`;
    }
  }
  
  return {
    target: {
      name: 'contactNumber',
      value: formatted
    }
  };
};
