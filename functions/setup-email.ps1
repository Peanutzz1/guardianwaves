# PowerShell script for Windows
Write-Host "🔧 Setting up OTP Email Configuration" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# Check if Firebase CLI is installed
try {
    firebase --version | Out-Null
    Write-Host "✅ Firebase CLI found" -ForegroundColor Green
} catch {
    Write-Host "❌ Firebase CLI is not installed." -ForegroundColor Red
    Write-Host "   Install it with: npm install -g firebase-tools" -ForegroundColor Yellow
    exit 1
}

Write-Host ""

# Prompt for email credentials
$EMAIL_USER = Read-Host "Enter your Gmail address"
$EMAIL_PASS = Read-Host "Enter your Gmail App Password (16 characters)" -AsSecureString
$EMAIL_PASS_PLAIN = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($EMAIL_PASS))

# Set Firebase Functions config
Write-Host ""
Write-Host "📧 Setting Firebase Functions config..." -ForegroundColor Cyan
firebase functions:config:set email.user="$EMAIL_USER" email.pass="$EMAIL_PASS_PLAIN"

Write-Host ""
Write-Host "✅ Email configuration set!" -ForegroundColor Green
Write-Host ""
Write-Host "📝 Next steps:" -ForegroundColor Yellow
Write-Host "   1. Deploy the function: firebase deploy --only functions:sendOTPEmail"
Write-Host "   2. Test by signing in as a new Google user"
Write-Host ""



