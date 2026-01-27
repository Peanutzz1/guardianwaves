/**
 * Safe storage utilities to handle localStorage/sessionStorage quota errors
 */

export const safeSessionStorageSet = (key, data) => {
  try {
    const jsonString = JSON.stringify(data);
    sessionStorage.setItem(key, jsonString);
    return true;
  } catch (error) {
    console.warn('SessionStorage quota exceeded or error:', error);
    
    // Try to clear some old data and retry
    try {
      // Clear old upload data
      const keysToCheck = ['uploadedFileData', 'vesselFormData', 'tempData'];
      keysToCheck.forEach(k => {
        if (k !== key && sessionStorage.getItem(k)) {
          sessionStorage.removeItem(k);
        }
      });
      
      // Retry storage
      const jsonString = JSON.stringify(data);
      sessionStorage.setItem(key, jsonString);
      return true;
    } catch (retryError) {
      console.error('Failed to store data even after cleanup:', retryError);
      return false;
    }
  }
};

export const safeLocalStorageSet = (key, data) => {
  try {
    const jsonString = JSON.stringify(data);
    localStorage.setItem(key, jsonString);
    return true;
  } catch (error) {
    console.warn('LocalStorage quota exceeded or error:', error);
    return false;
  }
};

export const safeStorageGet = (key, storage = sessionStorage) => {
  try {
    const item = storage.getItem(key);
    return item ? JSON.parse(item) : null;
  } catch (error) {
    console.warn('Error parsing storage data:', error);
    return null;
  }
};

export const safeSessionStorageGet = (key) => {
  return safeStorageGet(key, sessionStorage);
};

export const safeSessionStorageRemove = (key) => {
  try {
    sessionStorage.removeItem(key);
    return true;
  } catch (error) {
    console.warn('Error removing sessionStorage item:', error);
    return false;
  }
};

export const clearOldUploadData = () => {
  try {
    // Only clear truly old/temporary data, not current uploadedFileData
    const keysToRemove = ['vesselFormData', 'tempUploadData', 'oldUploadData'];
    keysToRemove.forEach(key => {
      safeSessionStorageRemove(key);
    });
    return true;
  } catch (error) {
    console.warn('Error clearing old upload data:', error);
    return false;
  }
};

export const clearExpiredStorageData = () => {
  try {
    const now = Date.now();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours
    
    // Check sessionStorage
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key && (key.includes('temp') || key.includes('upload'))) {
        const data = safeStorageGet(key, sessionStorage);
        if (data && data.timestamp && (now - data.timestamp > maxAge)) {
          sessionStorage.removeItem(key);
        }
      }
    }
  } catch (error) {
    console.warn('Error cleaning expired storage data:', error);
  }
};