import { db } from '../firebase';
import { doc, updateDoc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import loggingService from './loggingService';
import { sendVesselApprovalEmail } from './vesselApprovalEmailService';

/**
 * Multi-Step Vessel Approval Service
 * 
 * Approval Steps:
 * - Step 1-3: Auto-approved (Basic vessel info, General particulars, Manning requirements)
 * - Step 4: Requires Naga Coast Guard verification (Certificates verification)
 * - Step 5: Requires final admin approval (Officers & Crew verification)
 */

class VesselApprovalService {
  /**
   * Define approval steps
   */
  static STEPS = {
    SUBMITTED: { 
      step: 0, 
      name: 'Submitted', 
      description: 'Initial submission',
      color: '#6b7280',
      icon: '📝'
    },
    STEP1_2_3_APPROVED: { 
      step: 1, 
      name: 'Basic Info Approved', 
      description: 'Vessel information, particulars, and manning requirements verified',
      color: '#10b981',
      icon: '✅',
      autoApproved: true
    },
    AWAITING_COAST_GUARD: { 
      step: 2, 
      name: 'Coast Guard Verification', 
      description: 'Visit Naga Coast Guard for certificate verification',
      color: '#f59e0b',
      icon: '🏢',
      requiresManualVerification: true,
      verificationLocation: 'Naga Coast Guard'
    },
    COAST_GUARD_VERIFIED: { 
      step: 3, 
      name: 'Coast Guard Verified', 
      description: 'Certificates verified by Naga Coast Guard',
      color: '#3b82f6',
      icon: '🛡️'
    },
    AWAITING_ADMIN_FINAL: { 
      step: 4, 
      name: 'Final Admin Review', 
      description: 'Awaiting final admin approval for officers & crew',
      color: '#8b5cf6',
      icon: '👤'
    },
    APPROVED: { 
      step: 5, 
      name: 'Fully Approved', 
      description: 'Vessel registration fully approved',
      color: '#059669',
      icon: '🎉',
      isFinal: true
    },
    DECLINED: { 
      step: -1, 
      name: 'Declined', 
      description: 'Vessel registration declined',
      color: '#ef4444',
      icon: '❌'
    }
  };

  /**
   * Get approval step details by status code
   */
  static getStepByCode(statusCode) {
    return Object.values(this.STEPS).find(step => step.code === statusCode);
  }

  /**
   * Get all approval steps in order
   */
  static getApprovalSteps() {
    return [
      this.STEPS.SUBMITTED,
      this.STEPS.STEP1_2_3_APPROVED,
      this.STEPS.AWAITING_COAST_GUARD,
      this.STEPS.COAST_GUARD_VERIFIED,
      this.STEPS.AWAITING_ADMIN_FINAL,
      this.STEPS.APPROVED
    ];
  }

  /**
   * Auto-approve Steps 1-3 when vessel is submitted
   * This validates basic vessel information, general particulars, and manning requirements
   */
  static async autoApproveSteps1To3(vesselData) {
    try {
      console.log('🚀 Starting auto-approval for Steps 1-3');
      
      // Validate required fields for auto-approval
      const validationResult = this.validateSteps1To3(vesselData);
      
      if (!validationResult.isValid) {
        console.error('❌ Validation failed for steps 1-3:', validationResult.errors);
        throw new Error(`Auto-approval failed: ${validationResult.errors.join(', ')}`);
      }

      console.log('✅ Steps 1-3 validation passed, proceeding with auto-approval');

      const updateData = {
        approvalStep: 1, // Step 1-3 approved
        approvalStatus: 'step1_2_3_approved',
        approvalHistory: [
          {
            step: 1,
            status: 'approved',
            approvedAt: new Date().toISOString(),
            approvedBy: 'system',
            approvedByName: 'Auto Approval System',
            comments: 'Auto-approved: Vessel information, general particulars, and manning requirements verified'
          }
        ],
        lastUpdated: new Date().toISOString(),
        // Keep legacy submissionStatus for backward compatibility
        submissionStatus: 'pending'
      };

      return updateData;
    } catch (error) {
      console.error('❌ Error in auto-approval:', error);
      throw error;
    }
  }

  /**
   * Validate Steps 1-3 data
   */
  static validateSteps1To3(vesselData) {
    const errors = [];

    // Step 1: Vessel Information
    if (!vesselData.vesselName || vesselData.vesselName.trim() === '') {
      errors.push('Vessel name is required');
    }
    if (!vesselData.imoNumber || vesselData.imoNumber.trim() === '') {
      errors.push('Official number is required');
    }
    if (!vesselData.vesselType || vesselData.vesselType.trim() === '') {
      errors.push('Vessel type is required');
    }
    if (!vesselData.companyOwner || vesselData.companyOwner.trim() === '') {
      errors.push('Company/Owner is required');
    }

    // Step 2: General Particulars
    if (!vesselData.grossTonnage || vesselData.grossTonnage === '') {
      errors.push('Gross tonnage is required');
    }
    if (!vesselData.netTonnage || vesselData.netTonnage === '') {
      errors.push('Net tonnage is required');
    }
    if (!vesselData.yearBuilt || vesselData.yearBuilt === '') {
      errors.push('Year built is required');
    }

    // Step 3: Manning Requirements
    if (!vesselData.minimumSafeManningIssueDate || vesselData.minimumSafeManningIssueDate.trim() === '') {
      errors.push('Minimum Safe Manning issue date is required');
    }
    if (!vesselData.crewListNumber || vesselData.crewListNumber.trim() === '') {
      errors.push('Crew list number is required');
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Update approval step (for admin/coast guard use)
   */
  static async updateApprovalStep(vesselId, newStep, adminUser, comments = '') {
    try {
      console.log(`📝 Updating vessel ${vesselId} to step ${newStep}`);

      // Get current vessel data
      const vesselDoc = await getDoc(doc(db, 'vessels', vesselId));
      if (!vesselDoc.exists()) {
        throw new Error('Vessel not found');
      }

      const currentData = vesselDoc.data();
      const currentHistory = currentData.approvalHistory || [];
      
      // Get step details
      const stepDetails = Object.values(this.STEPS).find(s => s.step === newStep);
      if (!stepDetails) {
        throw new Error(`Invalid step: ${newStep}`);
      }

      // Build update data
      const updateData = {
        approvalStep: newStep,
        approvalStatus: this.getStatusCodeFromStep(newStep),
        lastUpdated: new Date().toISOString()
      };

      // Add to approval history
      currentHistory.push({
        step: newStep,
        status: stepDetails.name.toLowerCase(),
        approvedAt: new Date().toISOString(),
        approvedBy: adminUser?.uid || 'system',
        approvedByName: adminUser?.displayName || adminUser?.email || 'System',
        comments: comments || stepDetails.description
      });

      updateData.approvalHistory = currentHistory;

      // Update legacy submissionStatus for compatibility
      if (newStep === 5) {
        updateData.submissionStatus = 'approved';
        updateData.reviewedAt = new Date().toISOString();
        updateData.reviewedBy = adminUser?.uid;
      }

      // Update vessel document
      await updateDoc(doc(db, 'vessels', vesselId), updateData);

      // Send email notification when vessel is fully approved (step 5)
      if (newStep === 5) {
        try {
          const vesselData = vesselDoc.data();
          const userId = vesselData?.userId;
          const vesselName = vesselData?.vesselName || 'Unknown Vessel';

          if (userId) {
            // Fetch client email from client collection
            let clientEmail = null;
            let clientName = null;

            try {
              // Try to get from 'client' collection first
              const clientDoc = await getDoc(doc(db, 'client', userId));
              if (clientDoc.exists()) {
                const clientData = clientDoc.data();
                clientEmail = clientData.email;
                clientName = clientData.name || clientData.displayName || clientData.username;
              } else {
                // Try 'users' collection as fallback
                const userDoc = await getDoc(doc(db, 'users', userId));
                if (userDoc.exists()) {
                  const userData = userDoc.data();
                  clientEmail = userData.email;
                  clientName = userData.name || userData.displayName || userData.username;
                }
              }
            } catch (emailFetchError) {
              console.error('❌ Error fetching client email:', emailFetchError);
            }

            if (clientEmail) {
              console.log('📧 Sending approval email notification to:', clientEmail);
              const emailResult = await sendVesselApprovalEmail(
                vesselId,
                vesselName,
                clientEmail,
                clientName
              );

              if (emailResult.success) {
                console.log('✅ Approval email notification sent successfully');
              } else {
                console.warn('⚠️ Failed to send approval email notification:', emailResult.error);
                // Don't fail the approval process if email fails
              }
            } else {
              console.warn('⚠️ Client email not found for userId:', userId);
            }
          } else {
            console.warn('⚠️ No userId found for vessel:', vesselId);
          }
        } catch (emailError) {
          console.error('❌ Error sending approval email notification:', emailError);
          // Don't fail the approval process if email fails
        }
      }

      // Log admin action for approval step update
      try {
        const vesselData = vesselDoc.data();
        const actionMap = {
          1: 'VESSEL_STEP_APPROVED',
          2: 'VESSEL_AWAITING_COAST_GUARD',
          3: 'VESSEL_COAST_GUARD_VERIFIED',
          4: 'VESSEL_AWAITING_FINAL_APPROVAL',
          5: 'VESSEL_APPROVED',
          '-1': 'VESSEL_REJECTED'
        };
        
        const action = actionMap[newStep] || 'VESSEL_APPROVAL_STEP_UPDATED';
        const adminRole = adminUser?.role || 'admin';
        
        await loggingService.logAdminEvent(
          action,
          adminUser?.uid || 'system',
          adminUser?.email || adminUser?.displayName || 'system',
          adminRole,
          `Updated vessel "${vesselData?.vesselName || 'Unknown'}" to step ${newStep}: ${stepDetails.name}`,
          {
            vesselId,
            vesselName: vesselData?.vesselName,
            approvalStep: newStep,
            stepName: stepDetails.name,
            comments: comments || stepDetails.description,
            previousStep: currentData.approvalStep,
            userId: vesselData?.userId
          }
        );
      } catch (logError) {
        console.error('❌ Error logging approval step update:', logError);
        // Don't fail the operation if logging fails
      }

      console.log(`✅ Successfully updated vessel ${vesselId} to step ${newStep}`);

      return {
        success: true,
        vesselId,
        approvalStep: newStep,
        approvalStatus: updateData.approvalStatus
      };
    } catch (error) {
      console.error('❌ Error updating approval step:', error);
      throw error;
    }
  }

  /**
   * Get status code from step number
   */
  static getStatusCodeFromStep(step) {
    const statusMap = {
      0: 'submitted',
      1: 'step1_2_3_approved',
      2: 'awaiting_coast_guard',
      3: 'coast_guard_verified',
      4: 'awaiting_admin_final',
      5: 'approved',
      '-1': 'declined'
    };
    return statusMap[step] || 'unknown';
  }

  /**
   * Get user-friendly status display
   */
  static getStatusDisplay(vesselData) {
    const step = vesselData.approvalStep ?? 0;
    const legacyStatus = vesselData.submissionStatus;

    // Prioritize new approval system
    if (step !== undefined && step !== null) {
      return Object.values(this.STEPS).find(s => s.step === step) || this.STEPS.SUBMITTED;
    }

    // Fallback to legacy status
    if (legacyStatus === 'approved') {
      return this.STEPS.APPROVED;
    } else if (legacyStatus === 'pending') {
      return this.STEPS.SUBMITTED;
    } else if (legacyStatus === 'declined') {
      return this.STEPS.DECLINED;
    }

    return this.STEPS.SUBMITTED;
  }

  /**
   * Get next action required for client
   */
  static getNextAction(vesselData) {
    const status = this.getStatusDisplay(vesselData);
    
    switch (status.step) {
      case 0:
        return {
          action: 'Waiting for auto-approval',
          description: 'Your vessel information is being automatically verified...',
          canEdit: false
        };
      
      case 1:
        return {
          action: 'Visit Naga Coast Guard',
          description: 'Please visit the Naga Coast Guard office to verify your certificates and licenses.',
          location: 'Naga Coast Guard',
          locationMapUrl: 'https://www.google.com/maps/place/Philippine+Coast+Guard+Coast+Guard+District+Central+Visayas+Coast+Guard+Station+Cebu+Coast+Guard+Sub+-+Station+Naga/@10.2046432,123.7607219,21z/data=!4m6!3m5!1s0x33a97851da8d4779:0x43adb4601e05970c!8m2!3d10.2046554!4d123.7608594!16s%2Fg%2F11clwl9spm?entry=ttu&g_ep=EgoyMDI1MTAyMi4wIKXMDSoASAFQAw%3D%3D',
          contact: 'Check with your local Coast Guard office',
          canEdit: false
        };
      
      case 2:
        return {
          action: 'Waiting for Coast Guard Verification',
          description: 'Your documents are being verified by the Naga Coast Guard. Please wait for updates.',
          canEdit: false
        };
      
      case 3:
        return {
          action: 'Waiting for Final Admin Approval',
          description: 'Coast Guard verification completed. Awaiting final admin approval for officers and crew.',
          canEdit: false
        };
      
      case 4:
        return {
          action: 'Waiting for Final Admin Approval',
          description: 'Your vessel is pending final admin review for officers and crew verification.',
          canEdit: false
        };
      
      case 5:
        return {
          action: 'Fully Approved',
          description: 'Your vessel registration has been fully approved!',
          canEdit: true
        };
      
      default:
        return {
          action: 'Status Unknown',
          description: 'Please contact support for assistance.',
          canEdit: false
        };
    }
  }
}

export default VesselApprovalService;

