// Certificate Validation Utilities
// Provides additional validation methods for certificate processing

class CertificateValidationUtils {
  constructor() {
    // Common certificate file name patterns
    this.certificateFileNamePatterns = [
      /certificate/i,
      /cert/i,
      /cpc/i,
      /maritime/i,
      /marina/i,
      /safety/i,
      /management/i,
      /cargo/i,
      /securing/i,
      /registry/i,
      /ownership/i,
      /tonnage/i,
      /measurement/i,
      /seawage/i,
      /pollution/i,
      /prevention/i,
      /ship/i,
      /station/i,
      /license/i,
      /permit/i,
      /tourism/i,
      /accreditation/i,
      /pleasure/i,
      /yacht/i,
      /provisional/i,
      /authority/i,
      /rider/i,
      /sirb/i,
      /seafarer/i,
      /identification/i,
      /record/i,
      /book/i
    ];

    // Non-certificate file name patterns
    this.nonCertificateFileNamePatterns = [
      /game/i,
      /gaming/i,
      /dota/i,
      /league/i,
      /legends/i,
      /counter/i,
      /strike/i,
      /csgo/i,
      /valorant/i,
      /overwatch/i,
      /minecraft/i,
      /fortnite/i,
      /pubg/i,
      /instagram/i,
      /facebook/i,
      /twitter/i,
      /tiktok/i,
      /snapchat/i,
      /youtube/i,
      /selfie/i,
      /photo/i,
      /picture/i,
      /meme/i,
      /funny/i,
      /joke/i,
      /food/i,
      /travel/i,
      /movie/i,
      /film/i,
      /music/i,
      /song/i,
      /book/i,
      /novel/i
    ];

    // Certificate-specific text patterns that should appear in legitimate certificates
    this.certificateTextPatterns = {
      // Philippine maritime authority patterns
      marina: [
        /maritime\s+industry\s+authority/i,
        /marina\s+board/i,
        /by\s+authority\s+of\s+the\s+marina\s+board/i,
        /maritime\s+industry\s+authority/i
      ],
      
      // Certificate types
      certificateTypes: [
        /certificate\s+of\s+public\s+convenience/i,
        /safety\s+management\s+certificate/i,
        /cargo\s+securing\s+manual\s+compliance\s+certificate/i,
        /certificate\s+of\s+registry/i,
        /certificate\s+of\s+ownership/i,
        /tonnage\s+measurement/i,
        /seawage\s+pollution\s+prevention\s+certificate/i,
        /ship\s+station\s+license/i,
        /special\s+permit/i,
        /tourism\s+accreditation\s+certificate/i,
        /pleasure\s+yacht\s+license/i,
        /provisional\s+authority/i,
        /rider/i
      ],
      
      // Document structure patterns
      documentStructure: [
        /issued\s+by/i,
        /valid\s+until/i,
        /expiry\s+date/i,
        /certificate\s+number/i,
        /date\s+issued/i,
        /certificate\s+holder/i,
        /authorized\s+vessels/i,
        /service\s+authorization/i,
        /legal\s+basis/i,
        /pursuant\s+to/i
      ],
      
      // Government/regulatory patterns
      government: [
        /republic\s+act/i,
        /section\s+\d+.*?rule/i,
        /pursuant\s+to/i,
        /by\s+authority/i,
        /government/i,
        /department/i,
        /ministry/i,
        /board/i,
        /commission/i,
        /regulatory/i,
        /compliance/i,
        /inspection/i,
        /survey/i,
        /audit/i
      ],
      
      // Vessel-related patterns
      vessel: [
        /vessel\s+name/i,
        /ship\s+name/i,
        /imo\s+number/i,
        /call\s+sign/i,
        /gross\s+tonnage/i,
        /net\s+tonnage/i,
        /length/i,
        /breadth/i,
        /depth/i,
        /year\s+built/i,
        /place\s+built/i,
        /builder/i,
        /home\s+port/i,
        /flag\s+state/i,
        /hull\s+material/i
      ],
      
      // Date patterns
      dates: [
        /\d{1,2}\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}/i,
        /\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/g,
        /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2},\s+\d{4}/gi
      ]
    };

    // Non-certificate text patterns that indicate invalid content
    this.nonCertificateTextPatterns = {
      // Gaming patterns
      gaming: [
        /game/i,
        /gaming/i,
        /player/i,
        /score/i,
        /level/i,
        /quest/i,
        /mission/i,
        /character/i,
        /hero/i,
        /enemy/i,
        /boss/i,
        /weapon/i,
        /armor/i,
        /item/i,
        /inventory/i,
        /skill/i,
        /ability/i,
        /spell/i,
        /magic/i,
        /combat/i,
        /battle/i,
        /fight/i,
        /arena/i,
        /dungeon/i,
        /raid/i,
        /guild/i,
        /clan/i,
        /dota/i,
        /league/i,
        /legends/i,
        /counter/i,
        /strike/i,
        /world/i,
        /warcraft/i,
        /minecraft/i,
        /fortnite/i,
        /pubg/i,
        /valorant/i,
        /overwatch/i,
        /csgo/i
      ],
      
      // Social media patterns
      socialMedia: [
        /instagram/i,
        /facebook/i,
        /twitter/i,
        /tiktok/i,
        /snapchat/i,
        /youtube/i,
        /like/i,
        /follow/i,
        /share/i,
        /comment/i,
        /post/i,
        /story/i,
        /reel/i
      ],
      
      // Entertainment patterns
      entertainment: [
        /movie/i,
        /film/i,
        /cinema/i,
        /theater/i,
        /concert/i,
        /show/i,
        /performance/i,
        /actor/i,
        /actress/i,
        /director/i,
        /producer/i,
        /music/i,
        /song/i,
        /album/i,
        /book/i,
        /novel/i,
        /magazine/i,
        /newspaper/i,
        /article/i,
        /blog/i
      ],
      
      // Personal/random content patterns
      personal: [
        /selfie/i,
        /photo/i,
        /picture/i,
        /image/i,
        /screenshot/i,
        /meme/i,
        /funny/i,
        /joke/i,
        /humor/i,
        /comedy/i,
        /cartoon/i,
        /anime/i,
        /manga/i,
        /food/i,
        /recipe/i,
        /cooking/i,
        /restaurant/i,
        /travel/i,
        /vacation/i,
        /family/i,
        /friend/i,
        /party/i,
        /celebration/i,
        /birthday/i,
        /wedding/i
      ]
    };
  }

  // Validate file name for certificate characteristics
  validateFileName(fileName) {
    const lowerFileName = fileName.toLowerCase();
    
    // Check for certificate-related patterns in filename
    const certificateMatches = this.certificateFileNamePatterns.filter(pattern => 
      pattern.test(lowerFileName)
    );
    
    // Check for non-certificate patterns in filename
    const nonCertificateMatches = this.nonCertificateFileNamePatterns.filter(pattern => 
      pattern.test(lowerFileName)
    );
    
    return {
      fileName: fileName,
      certificateMatches: certificateMatches.length,
      nonCertificateMatches: nonCertificateMatches.length,
      isLikelyCertificate: certificateMatches.length > 0 && nonCertificateMatches.length === 0,
      isLikelyNotCertificate: nonCertificateMatches.length > 0,
      confidence: this.calculateFileNameConfidence(certificateMatches.length, nonCertificateMatches.length)
    };
  }

  // Calculate confidence based on filename patterns
  calculateFileNameConfidence(certificateMatches, nonCertificateMatches) {
    if (nonCertificateMatches > 0) {
      return 0; // Definitely not a certificate if non-certificate patterns found
    }
    
    if (certificateMatches === 0) {
      return 0.5; // Neutral if no patterns found
    }
    
    // Higher confidence with more certificate patterns
    return Math.min(0.9, 0.5 + (certificateMatches * 0.1));
  }

  // Validate text content for certificate characteristics
  validateTextContent(text) {
    const lowerText = text.toLowerCase();
    
    const results = {
      certificatePatterns: {},
      nonCertificatePatterns: {},
      overallScore: 0,
      confidence: 0,
      isValid: false
    };
    
    // Check certificate patterns
    Object.keys(this.certificateTextPatterns).forEach(category => {
      const patterns = this.certificateTextPatterns[category];
      const matches = patterns.filter(pattern => pattern.test(text));
      results.certificatePatterns[category] = {
        patterns: patterns.length,
        matches: matches.length,
        ratio: matches.length / patterns.length
      };
    });
    
    // Check non-certificate patterns
    Object.keys(this.nonCertificateTextPatterns).forEach(category => {
      const patterns = this.nonCertificateTextPatterns[category];
      const matches = patterns.filter(pattern => pattern.test(text));
      results.nonCertificatePatterns[category] = {
        patterns: patterns.length,
        matches: matches.length,
        ratio: matches.length / patterns.length
      };
    });
    
    // Calculate overall score
    results.overallScore = this.calculateTextScore(results.certificatePatterns, results.nonCertificatePatterns);
    results.confidence = results.overallScore;
    results.isValid = this.determineTextValidity(results);
    
    return results;
  }

  // Calculate text validation score
  calculateTextScore(certificatePatterns, nonCertificatePatterns) {
    let score = 0;
    
    // Positive score for certificate patterns
    Object.keys(certificatePatterns).forEach(category => {
      const categoryData = certificatePatterns[category];
      score += categoryData.ratio * 0.2; // Each category contributes up to 0.2
    });
    
    // Negative score for non-certificate patterns
    Object.keys(nonCertificatePatterns).forEach(category => {
      const categoryData = nonCertificatePatterns[category];
      score -= categoryData.ratio * 0.3; // Each category can reduce score by up to 0.3
    });
    
    // Ensure score is between 0 and 1
    return Math.max(0, Math.min(1, score));
  }

  // Determine if text is valid based on patterns
  determineTextValidity(results) {
    const { certificatePatterns, nonCertificatePatterns, overallScore } = results;
    
    // Check for strong certificate indicators
    const hasStrongCertificateIndicators = (
      certificatePatterns.marina?.matches > 0 ||
      certificatePatterns.certificateTypes?.matches > 0 ||
      certificatePatterns.documentStructure?.matches > 2
    );
    
    // Check for strong non-certificate indicators
    const hasStrongNonCertificateIndicators = (
      nonCertificatePatterns.gaming?.matches > 0 ||
      nonCertificatePatterns.socialMedia?.matches > 0 ||
      nonCertificatePatterns.entertainment?.matches > 0 ||
      nonCertificatePatterns.personal?.matches > 0
    );
    
    // Make decision based on score and indicators
    if (hasStrongNonCertificateIndicators) {
      return false;
    }
    
    if (hasStrongCertificateIndicators && overallScore > 0.3) {
      return true;
    }
    
    if (overallScore > 0.6) {
      return true;
    }
    
    if (overallScore < 0.2) {
      return false;
    }
    
    // Medium score - require additional indicators
    return hasStrongCertificateIndicators;
  }

  // Quick validation for obvious non-certificate content
  isObviousNonCertificate(text, fileName = '') {
    const lowerText = text.toLowerCase();
    const lowerFileName = fileName.toLowerCase();
    
    // Check for gaming content
    const gamingKeywords = ['dota', 'league', 'legends', 'counter', 'strike', 'csgo', 'valorant', 'overwatch', 'game', 'gaming'];
    const hasGamingContent = gamingKeywords.some(keyword => 
      lowerText.includes(keyword) || lowerFileName.includes(keyword)
    );
    
    // Check for social media content
    const socialKeywords = ['instagram', 'facebook', 'twitter', 'tiktok', 'snapchat', 'like', 'follow', 'share'];
    const hasSocialContent = socialKeywords.some(keyword => 
      lowerText.includes(keyword) || lowerFileName.includes(keyword)
    );
    
    // Check for entertainment content
    const entertainmentKeywords = ['movie', 'film', 'music', 'song', 'book', 'novel'];
    const hasEntertainmentContent = entertainmentKeywords.some(keyword => 
      lowerText.includes(keyword) || lowerFileName.includes(keyword)
    );
    
    // Check for personal content
    const personalKeywords = ['selfie', 'photo', 'picture', 'meme', 'funny', 'joke', 'food', 'travel'];
    const hasPersonalContent = personalKeywords.some(keyword => 
      lowerText.includes(keyword) || lowerFileName.includes(keyword)
    );
    
    return hasGamingContent || hasSocialContent || hasEntertainmentContent || hasPersonalContent;
  }

  // Get validation summary for debugging
  getValidationSummary(file, text, validationResult) {
    return {
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      textLength: text ? text.length : 0,
      textPreview: text ? text.substring(0, 200) + '...' : 'No text',
      validationResult: validationResult,
      timestamp: new Date().toISOString()
    };
  }

  // Validate certificate-specific patterns
  validateCertificatePatterns(text) {
    const patterns = {
      // Philippine maritime certificate patterns
      certificateOfPublicConvenience: /certificate\s+of\s+public\s+convenience/i,
      maritimeIndustryAuthority: /maritime\s+industry\s+authority/i,
      marinaBoard: /marina\s+board/i,
      safetyManagement: /safety\s+management\s+certificate/i,
      cargoSecuring: /cargo\s+securing\s+manual/i,
      
      // Document structure patterns
      issuedBy: /issued\s+by/i,
      validUntil: /valid\s+until/i,
      expiryDate: /expiry\s+date/i,
      certificateNumber: /certificate\s+number/i,
      dateIssued: /date\s+issued/i,
      
      // Government/regulatory patterns
      republicAct: /republic\s+act/i,
      sectionRule: /section\s+\d+.*?rule/i,
      pursuantTo: /pursuant\s+to/i,
      
      // Vessel-related patterns
      vesselName: /vessel\s+name/i,
      shipName: /ship\s+name/i,
      imoNumber: /imo\s+number/i,
      callSign: /call\s+sign/i,
      
      // Date patterns
      philippineDateFormat: /\d{1,2}\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}/i,
      standardDateFormat: /\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/i,
      
      // Certificate holder patterns
      certificateHolder: /certificate\s+holder/i,
      companyName: /company|operator|applicant/i,
      
      // Legal basis patterns
      legalBasis: /legal\s+basis/i,
      authorizedVessels: /authorized\s+vessels/i,
      serviceAuthorization: /service\s+authorization/i
    };
    
    const matches = {};
    let totalMatches = 0;
    
    Object.keys(patterns).forEach(patternName => {
      const pattern = patterns[patternName];
      const match = text.match(pattern);
      matches[patternName] = !!match;
      if (match) totalMatches++;
    });
    
    return {
      matches,
      totalMatches,
      hasCertificateStructure: totalMatches >= 3, // At least 3 patterns should match
      patternDetails: matches
    };
  }
}

export default new CertificateValidationUtils();
