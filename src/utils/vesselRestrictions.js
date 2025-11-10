import { db } from '../firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';

/**
 * Check if a user already has a registered vessel
 * @param {string} userId - The user's UID
 * @returns {Promise<{hasVessel: boolean, vesselData: object|null}>}
 */
export const checkUserVesselExists = async (userId) => {
  try {
    if (!userId) {
      return { hasVessel: false, vesselData: null };
    }

    // Query vessels collection for user's vessels
    const vesselsRef = collection(db, 'vessels');
    const q = query(vesselsRef, where('userId', '==', userId));
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
      return { hasVessel: false, vesselData: null };
    }

    // Get the first vessel (since we only allow one per user)
    const vesselDoc = querySnapshot.docs[0];
    const vesselData = {
      id: vesselDoc.id,
      ...vesselDoc.data()
    };

    return { hasVessel: true, vesselData };
  } catch (error) {
    console.error('Error checking user vessel:', error);
    return { hasVessel: false, vesselData: null };
  }
};

/**
 * Check if user can register a new vessel (one vessel per account policy)
 * @param {string} userId - The user's UID
 * @returns {Promise<{canRegister: boolean, reason: string, existingVessel: object|null}>}
 */
export const canUserRegisterVessel = async (userId) => {
  try {
    const { hasVessel, vesselData } = await checkUserVesselExists(userId);
    
    if (hasVessel) {
      return {
        canRegister: false,
        reason: 'You can only register one vessel per account. You already have a registered vessel.',
        existingVessel: vesselData
      };
    }

    return {
      canRegister: true,
      reason: '',
      existingVessel: null
    };
  } catch (error) {
    console.error('Error checking vessel registration eligibility:', error);
    return {
      canRegister: false,
      reason: 'Unable to verify registration eligibility. Please try again.',
      existingVessel: null
    };
  }
};
