import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';

export const isProfileComplete = async (uid) => {
  try {
    const userDoc = await getDoc(doc(db, 'users', uid));
    if (!userDoc.exists()) {
      return false;
    }
    
    const userData = userDoc.data();
    return !!(
      userData.name &&
      userData.role &&
      userData.idNumber
    );
  } catch (error) {
    console.error('Error checking profile completion:', error);
    return false;
  }
};
