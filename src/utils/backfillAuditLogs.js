import { db } from '../config/firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';
import loggingService from '../services/loggingService';

/**
 * Backfills audit logs for existing vessel access
 */
export async function backfillVesselAccessLogs() {
  try {
    console.log('🔄 Starting audit log backfill...');
    
    // Get all client users
    const clientsSnapshot = await getDocs(collection(db, 'client'));
    
    for (const clientDoc of clientsSnapshot.docs) {
      const userData = clientDoc.data();
      
      // Process each vessel access entry
      if (userData.vesselAccess && Array.isArray(userData.vesselAccess)) {
        for (const access of userData.vesselAccess) {
          if (access.isActive) {
            // Create audit log for active access
            await loggingService.logVesselEvent(
              'VESSEL_ACCESS_GRANTED',
              access.vesselId,
              access.vesselName,
              clientDoc.id,
              userData.email,
              'crew',
              `Access granted to vessel "${access.vesselName}" for ${userData.email}`,
              {
                accessLevel: access.accessLevel,
                validUntil: access.validUntil,
                grantedBy: access.grantedBy,
                grantedAt: access.grantedAt,
                backfilled: true
              },
              'VESSEL_ACCESS'
            );
            console.log(`✅ Backfilled access grant log for ${userData.email} - ${access.vesselName}`);
          } else if (access.revokedAt) {
            // Create audit log for revoked access
            await loggingService.logVesselEvent(
              'VESSEL_ACCESS_REVOKED',
              access.vesselId,
              access.vesselName,
              clientDoc.id,
              userData.email,
              'crew',
              `Access revoked from vessel "${access.vesselName}" for user ${userData.email}`,
              {
                accessLevel: access.accessLevel,
                revokedBy: access.revokedBy,
                revokedAt: access.revokedAt,
                revocationReason: access.revocationReason || 'Access revoked',
                backfilled: true
              },
              'VESSEL_ACCESS'
            );
            console.log(`✅ Backfilled access revocation log for ${userData.email} - ${access.vesselName}`);
          }
        }
      }
    }
    
    console.log('✅ Audit log backfill completed successfully');
  } catch (error) {
    console.error('❌ Error during audit log backfill:', error);
    throw error;
  }
}








