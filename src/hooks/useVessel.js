import { useState, useEffect, useCallback } from 'react';
import vesselService from '../services/vesselService';

/**
 * Custom hook for fetching vessel data by ID
 * @param {string} vesselId - The Firestore document ID
 * @param {Object} options - Configuration options
 * @returns {Object} - { vessel, vesselName, loading, error, refetch }
 */
export const useVesselById = (vesselId, options = {}) => {
  const {
    enabled = true,
    refetchOnMount = true
  } = options;

  const [vessel, setVessel] = useState(null);
  const [vesselName, setVesselName] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchVessel = useCallback(async () => {
    if (!vesselId || !enabled) {
      setVessel(null);
      setVesselName(null);
      setError(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const vesselData = await vesselService.getVesselById(vesselId);
      
      if (vesselData) {
        setVessel(vesselData);
        
        // Extract vessel name with fallback
        const name = vesselService.getVesselDisplayName(vesselData);
        setVesselName(name);
      } else {
        setVessel(null);
        setVesselName(null);
        setError(new Error('Vessel not found'));
      }
    } catch (err) {
      console.error('Error fetching vessel:', err);
      setError(err);
      setVessel(null);
      setVesselName(null);
    } finally {
      setLoading(false);
    }
  }, [vesselId, enabled]);

  useEffect(() => {
    if (refetchOnMount) {
      fetchVessel();
    }
  }, [fetchVessel, refetchOnMount]);

  return {
    vessel,
    vesselName,
    loading,
    error,
    refetch: fetchVessel
  };
};

/**
 * Custom hook for fetching vessel name only by ID
 * @param {string} vesselId - The Firestore document ID
 * @param {Object} options - Configuration options
 * @returns {Object} - { vesselName, loading, error, refetch }
 */
export const useVesselNameById = (vesselId, options = {}) => {
  const {
    enabled = true,
    refetchOnMount = true
  } = options;

  const [vesselName, setVesselName] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchVesselName = useCallback(async () => {
    if (!vesselId || !enabled) {
      setVesselName(null);
      setError(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const name = await vesselService.getVesselNameById(vesselId);
      setVesselName(name);
    } catch (err) {
      console.error('Error fetching vessel name:', err);
      setError(err);
      setVesselName(null);
    } finally {
      setLoading(false);
    }
  }, [vesselId, enabled]);

  useEffect(() => {
    if (refetchOnMount) {
      fetchVesselName();
    }
  }, [fetchVesselName, refetchOnMount]);

  return {
    vesselName,
    loading,
    error,
    refetch: fetchVesselName
  };
};

/**
 * Custom hook for fetching multiple vessels by IDs
 * @param {string[]} vesselIds - Array of Firestore document IDs
 * @param {Object} options - Configuration options
 * @returns {Object} - { vessels, vesselNames, loading, error, refetch }
 */
export const useVesselsByIds = (vesselIds, options = {}) => {
  const {
    enabled = true,
    refetchOnMount = true
  } = options;

  const [vessels, setVessels] = useState([]);
  const [vesselNames, setVesselNames] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchVessels = useCallback(async () => {
    if (!vesselIds || vesselIds.length === 0 || !enabled) {
      setVessels([]);
      setVesselNames({});
      setError(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const vesselsData = await vesselService.getVesselsByIds(vesselIds);
      setVessels(vesselsData);

      // Create a mapping of vessel ID to vessel name
      const namesMap = {};
      vesselsData.forEach(vessel => {
        namesMap[vessel.id] = vesselService.getVesselDisplayName(vessel);
      });
      setVesselNames(namesMap);
    } catch (err) {
      console.error('Error fetching vessels:', err);
      setError(err);
      setVessels([]);
      setVesselNames({});
    } finally {
      setLoading(false);
    }
  }, [vesselIds, enabled]);

  useEffect(() => {
    if (refetchOnMount) {
      fetchVessels();
    }
  }, [fetchVessels, refetchOnMount]);

  return {
    vessels,
    vesselNames,
    loading,
    error,
    refetch: fetchVessels
  };
};

/**
 * Custom hook for searching vessels by name
 * @param {string} searchTerm - Search term for vessel name
 * @param {string} userId - Optional user ID to filter by user's vessels
 * @param {Object} options - Configuration options
 * @returns {Object} - { vessels, loading, error, refetch }
 */
export const useVesselSearch = (searchTerm, userId = null, options = {}) => {
  const {
    enabled = true,
    minSearchLength = 2,
    refetchOnMount = true
  } = options;

  const [vessels, setVessels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const searchVessels = useCallback(async () => {
    if (!searchTerm || searchTerm.length < minSearchLength || !enabled) {
      setVessels([]);
      setError(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const vesselsData = await vesselService.searchVesselsByName(searchTerm, userId);
      setVessels(vesselsData);
    } catch (err) {
      console.error('Error searching vessels:', err);
      setError(err);
      setVessels([]);
    } finally {
      setLoading(false);
    }
  }, [searchTerm, userId, enabled, minSearchLength]);

  useEffect(() => {
    if (refetchOnMount) {
      searchVessels();
    }
  }, [searchVessels, refetchOnMount]);

  return {
    vessels,
    loading,
    error,
    refetch: searchVessels
  };
};

/**
 * Custom hook for fetching user's vessels
 * @param {string} userId - User ID
 * @param {Object} options - Configuration options
 * @returns {Object} - { vessels, loading, error, refetch }
 */
export const useUserVessels = (userId, options = {}) => {
  const {
    enabled = true,
    refetchOnMount = true
  } = options;

  const [vessels, setVessels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchUserVessels = useCallback(async () => {
    if (!userId || !enabled) {
      setVessels([]);
      setError(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const vesselsData = await vesselService.getUserVessels(userId);
      setVessels(vesselsData);
    } catch (err) {
      console.error('Error fetching user vessels:', err);
      setError(err);
      setVessels([]);
    } finally {
      setLoading(false);
    }
  }, [userId, enabled]);

  useEffect(() => {
    if (refetchOnMount) {
      fetchUserVessels();
    }
  }, [fetchUserVessels, refetchOnMount]);

  return {
    vessels,
    loading,
    error,
    refetch: fetchUserVessels
  };
};
