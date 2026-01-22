import { useEffect, useRef, useCallback, useState } from 'react';

/**
 * Custom hook for scroll-based refresh functionality
 * Triggers refresh when user scrolls to the bottom of the page
 * 
 * @param {Function} onRefresh - Callback function to execute when refresh is triggered
 * @param {Object} options - Configuration options
 * @param {number} options.threshold - Distance from bottom (in pixels) to trigger refresh (default: 100)
 * @param {number} options.debounceMs - Debounce delay in milliseconds (default: 300)
 * @param {boolean} options.enabled - Whether the scroll refresh is enabled (default: true)
 * @returns {Object} - Object containing refreshing state and manual refresh function
 */
const useScrollRefresh = (onRefresh, options = {}) => {
  const {
    threshold = 100, // Distance from bottom in pixels
    debounceMs = 300, // Debounce delay
    enabled = true
  } = options;

  const [refreshing, setRefreshing] = useState(false);
  const debounceTimerRef = useRef(null);
  const lastScrollYRef = useRef(0);
  const isRefreshingRef = useRef(false);

  const handleRefresh = useCallback(async () => {
    if (isRefreshingRef.current || !enabled) return;
    
    isRefreshingRef.current = true;
    setRefreshing(true);
    
    try {
      if (onRefresh && typeof onRefresh === 'function') {
        await onRefresh();
      }
    } catch (error) {
      console.error('Error during scroll refresh:', error);
    } finally {
      // Add a small delay before allowing another refresh
      setTimeout(() => {
        setRefreshing(false);
        isRefreshingRef.current = false;
      }, 1000);
    }
  }, [onRefresh, enabled]);

  useEffect(() => {
    if (!enabled) return;

    const handleScroll = () => {
      // Clear existing debounce timer
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      // Debounce scroll events
      debounceTimerRef.current = setTimeout(() => {
        const scrollY = window.scrollY || window.pageYOffset;
        const windowHeight = window.innerHeight;
        const documentHeight = document.documentElement.scrollHeight;
        
        // Calculate distance from bottom
        const distanceFromBottom = documentHeight - (scrollY + windowHeight);
        
        // Check if user scrolled to bottom (within threshold)
        // Also check if scrolling down (not up)
        const isScrollingDown = scrollY > lastScrollYRef.current;
        lastScrollYRef.current = scrollY;
        
        if (isScrollingDown && distanceFromBottom <= threshold && !isRefreshingRef.current) {
          console.log('🔄 Scroll refresh triggered - distance from bottom:', distanceFromBottom);
          handleRefresh();
        }
      }, debounceMs);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [handleRefresh, threshold, debounceMs, enabled]);

  const manualRefresh = useCallback(() => {
    handleRefresh();
  }, [handleRefresh]);

  return {
    refreshing,
    manualRefresh
  };
};

export default useScrollRefresh;

