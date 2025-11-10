#!/bin/bash

echo "🔧 Setting up OTP Email Configuration"
echo "======================================"
echo ""

# Check if Firebase CLI is installed
if ! command -v firebase &> /dev/null; then
    echo "❌ Firebase CLI is not installed."
    echo "   Install it with: npm install -g firebase-tools"
    exit 1
fi

echo "✅ Firebase CLI found"
echo ""

# Prompt for email credentials
read -p "Enter your Gmail address: " EMAIL_USER
read -sp "Enter your Gmail App Password (16 characters): " EMAIL_PASS
echo ""

# Set Firebase Functions config
echo "📧 Setting Firebase Functions config..."
firebase functions:config:set email.user="$EMAIL_USER" email.pass="$EMAIL_PASS"

echo ""
echo "✅ Email configuration set!"
echo ""
echo "📝 Next steps:"
echo "   1. Deploy the function: firebase deploy --only functions:sendOTPEmail"
echo "   2. Test by signing in as a new Google user"
echo ""



