/**
 * Vessel Approval Email Service
 * Sends email notifications to clients when their vessels are approved
 * Uses EmailJS (no Firebase Functions/Blaze plan required)
 */

/**
 * Send vessel approval notification email to client using EmailJS
 * @param {string} vesselId - The vessel ID
 * @param {string} vesselName - The vessel name
 * @param {string} clientEmail - The client's email address
 * @param {string} clientName - Optional client name
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const sendVesselApprovalEmail = async (vesselId, vesselName, clientEmail, clientName = null) => {
  try {
    console.log('📧 Sending vessel approval email notification via EmailJS...', {
      vesselId,
      vesselName,
      clientEmail,
      clientName
    });

    // Dynamic import to avoid errors if package not installed
    const emailjs = await import('@emailjs/browser');
    
    // Get EmailJS configuration from environment variables
    // Use a separate template ID for vessel approvals, or fallback to OTP template
    const EMAILJS_SERVICE_ID = process.env.REACT_APP_EMAILJS_SERVICE_ID || '';
    const EMAILJS_TEMPLATE_ID = process.env.REACT_APP_EMAILJS_VESSEL_APPROVAL_TEMPLATE_ID || process.env.REACT_APP_EMAILJS_TEMPLATE_ID || '';
    const EMAILJS_PUBLIC_KEY = process.env.REACT_APP_EMAILJS_PUBLIC_KEY || '';
    
    if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY) {
      console.error('❌ EmailJS not configured. Please set REACT_APP_EMAILJS_SERVICE_ID, REACT_APP_EMAILJS_TEMPLATE_ID (or REACT_APP_EMAILJS_VESSEL_APPROVAL_TEMPLATE_ID), and REACT_APP_EMAILJS_PUBLIC_KEY in your .env file');
      return {
        success: false,
        error: 'EmailJS not configured. Please check your environment variables.'
      };
    }

    // Initialize EmailJS
    emailjs.init(EMAILJS_PUBLIC_KEY);

    // Format approval date
    const approvalDate = new Date().toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });

    // Prepare template parameters
    // EmailJS template variables - send multiple variations to support different templates
    const templateParams = {
      // Vessel information
      vessel_name: vesselName,
      vesselName: vesselName,
      vessel_id: vesselId,
      vesselId: vesselId,
      
      // Client information
      client_email: clientEmail,
      clientEmail: clientEmail,
      to_email: clientEmail,
      user_email: clientEmail,
      email: clientEmail,
      
      client_name: clientName || clientEmail.split('@')[0],
      clientName: clientName || clientEmail.split('@')[0],
      to_name: clientName || clientEmail.split('@')[0],
      user_name: clientName || clientEmail.split('@')[0],
      name: clientName || clientEmail.split('@')[0],
      
      // Approval information
      approval_date: approvalDate,
      approvalDate: approvalDate,
      date: approvalDate,
      
      // Status
      status: 'Fully Approved',
      vessel_status: 'Fully Approved',
      
      // Dashboard link
      dashboard_url: 'https://guardianwaves-68df1.web.app/dashboard',
      dashboard_link: 'https://guardianwaves-68df1.web.app/dashboard',
      link: 'https://guardianwaves-68df1.web.app/dashboard',
      
      // Subject and message
      subject: `🎉 Your Vessel "${vesselName}" Has Been Approved!`,
      message: `We are pleased to inform you that your vessel "${vesselName}" has been fully approved!`,
      
      // From information
      from_name: 'Guardian Waves',
      reply_to: 'noreply@guardianwaves.com',
    };

    console.log('📧 EmailJS template params:', {
      service_id: EMAILJS_SERVICE_ID,
      template_id: EMAILJS_TEMPLATE_ID,
      public_key: EMAILJS_PUBLIC_KEY.substring(0, 10) + '...',
      recipient: clientEmail
    });

    // Send email using EmailJS
    const result = await emailjs.send(
      EMAILJS_SERVICE_ID,
      EMAILJS_TEMPLATE_ID,
      templateParams
    );

    console.log('✅ Vessel approval email sent successfully via EmailJS:', result);

    return {
      success: true,
      message: 'Vessel approval email sent successfully',
      emailId: result.text || result.status?.toString()
    };

  } catch (error) {
    console.error('❌ Error sending vessel approval email via EmailJS:', error);
    console.error('❌ Error details:', {
      status: error?.status,
      text: error?.text,
      message: error?.message,
      error: error
    });

    // Extract error message
    let errorMessage = 'Failed to send approval email notification';
    
    if (error?.status === 422) {
      errorMessage = 'EmailJS template configuration error. Please check your template variables.';
      console.error('⚠️ EmailJS 422 Error - Template variables may not match');
      console.error('💡 Check your EmailJS template uses these variables:');
      console.error('   - vessel_name, client_email, client_name, approval_date, dashboard_url');
    } else if (error?.text) {
      errorMessage = error.text;
    } else if (error?.message) {
      errorMessage = error.message;
    }

    return {
      success: false,
      error: errorMessage
    };
  }
};

const vesselApprovalEmailService = {
  sendVesselApprovalEmail
};
export default vesselApprovalEmailService;

