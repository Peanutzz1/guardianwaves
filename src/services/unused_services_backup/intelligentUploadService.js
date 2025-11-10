/**
 * Intelligent Upload Service
 * Uses AI Vision and multiple processing methods for accurate data extraction
 */

import aiVisionService from './aiVisionService';
import { processExcelFile } from '../utils/simpleFileProcessor';
import { VESSEL_TYPES } from '../models/VesselTypes';

class IntelligentUploadService {
  constructor() {
    this.processingMethods = [
      { name: 'ai_vision', priority: 1, description: 'AI Vision Analysis' },
      { name: 'ai_text', priority: 2, description: 'AI Text Processing' },
      { name: 'template', priority: 3, description: 'Template Matching' },
      { name: 'fallback', priority: 4, description: 'Fallback Extraction' }
    ];
  }

  /**
   * Main upload method with intelligent processing
   */
  async uploadWithIntelligentProcessing(file, progressCallback) {
    console.log('🧠 Starting intelligent upload processing...');
    
    const results = [];
    let bestResult = null;
    
    try {
      // Method 1: AI Vision (most accurate)
      if (aiVisionService.isAvailable()) {
        try {
          progressCallback?.(10, 'Analyzing document with AI Vision...');
          const visionResult = await this.processWithAIVision(file);
          if (visionResult) {
            results.push({
              method: 'ai_vision',
              data: visionResult,
              confidence: this.calculateConfidence(visionResult),
              description: 'AI Vision Analysis'
            });
            console.log('✅ AI Vision processing successful');
          }
        } catch (error) {
          console.log('❌ AI Vision failed:', error.message);
        }
      }

      // Method 2: AI Text Processing
      try {
        progressCallback?.(30, 'Processing with AI text analysis...');
        const aiResult = await this.processWithAIText(file);
        if (aiResult) {
          results.push({
            method: 'ai_text',
            data: aiResult,
            confidence: this.calculateConfidence(aiResult),
            description: 'AI Text Processing'
          });
          console.log('✅ AI Text processing successful');
        }
      } catch (error) {
        console.log('❌ AI Text processing failed:', error.message);
      }

      // Method 3: Template Processing
      try {
        progressCallback?.(50, 'Applying template matching...');
        const templateResult = await this.processWithTemplate(file);
        if (templateResult) {
          results.push({
            method: 'template',
            data: templateResult,
            confidence: this.calculateConfidence(templateResult),
            description: 'Template Matching'
          });
          console.log('✅ Template processing successful');
        }
      } catch (error) {
        console.log('❌ Template processing failed:', error.message);
      }

      // Method 4: Fallback Processing
      try {
        progressCallback?.(70, 'Using fallback extraction...');
        const fallbackResult = await this.processWithFallback(file);
        if (fallbackResult) {
          results.push({
            method: 'fallback',
            data: fallbackResult,
            confidence: this.calculateConfidence(fallbackResult),
            description: 'Fallback Extraction'
          });
          console.log('✅ Fallback processing successful');
        }
      } catch (error) {
        console.log('❌ Fallback processing failed:', error.message);
      }

      // Select best result
      bestResult = this.selectBestResult(results);
      
      progressCallback?.(100, 'Processing complete!');
      
      console.log('🏆 Best result selected:', bestResult?.method, 'with confidence:', bestResult?.confidence);
      
      return {
        success: true,
        data: bestResult?.data || {},
        processingMethod: bestResult?.method || 'none',
        confidence: bestResult?.confidence || 0,
        allResults: results,
        extractedData: bestResult?.data || {}
      };
      
    } catch (error) {
      console.error('Intelligent processing failed:', error);
      throw error;
    }
  }

  /**
   * Process with AI Vision
   */
  async processWithAIVision(file) {
    if (!aiVisionService.isAvailable()) {
      throw new Error('AI Vision not available');
    }
    
    return await aiVisionService.processExcelWithVision(file);
  }

  /**
   * Process with AI Text (existing method)
   */
  async processWithAIText(file) {
    // Use existing AI text processing
    const aiDocumentService = await import('./aiDocumentService');
    return await aiDocumentService.default.processDocument(file);
  }

  /**
   * Process with Template Matching
   */
  async processWithTemplate(file) {
    // Use existing template processing
    const templateService = await import('./templateProcessingService');
    return await templateService.default.processDocument(file);
  }

  /**
   * Process with Fallback
   */
  async processWithFallback(file) {
    // Use existing fallback processing
    return await processExcelFile(file);
  }

  /**
   * Select the best result from all processing methods
   */
  selectBestResult(results) {
    if (!results || results.length === 0) {
      return null;
    }

    // Sort by confidence and priority
    const sortedResults = results.sort((a, b) => {
      // First by confidence (higher is better)
      if (b.confidence !== a.confidence) {
        return b.confidence - a.confidence;
      }
      // Then by priority (lower number is better)
      const aPriority = this.processingMethods.find(m => m.name === a.method)?.priority || 999;
      const bPriority = this.processingMethods.find(m => m.name === b.method)?.priority || 999;
      return aPriority - bPriority;
    });

    const best = sortedResults[0];
    console.log('📊 Processing results:');
    results.forEach(result => {
      console.log(`  ${result.method}: ${result.confidence}% confidence`);
    });
    
    return best;
  }

  /**
   * Calculate confidence score for extracted data
   */
  calculateConfidence(data) {
    if (!data || !data.vesselData) return 0;
    
    const vesselData = data.vesselData;
    let score = 0;
    let totalFields = 0;
    
    // Check vessel information fields
    const vesselFields = [
      'vesselName', 'imoNumber', 'vesselType', 'master', 
      'chiefEngineer', 'contactNumber', 'companyOwner'
    ];
    
    vesselFields.forEach(field => {
      totalFields++;
      if (vesselData[field] && vesselData[field].toString().trim() !== '') {
        score++;
      }
    });
    
    // Check general particulars fields
    const generalFields = [
      'typeOfShip', 'grossTonnage', 'netTonnage', 'placeBuilt',
      'yearBuilt', 'builder', 'length', 'homeport', 'hullMaterial',
      'numberOfEngine', 'kilowatt'
    ];
    
    generalFields.forEach(field => {
      totalFields++;
      if (vesselData[field] && vesselData[field].toString().trim() !== '') {
        score++;
      }
    });
    
    // Check crew data
    if (data.crewData && Array.isArray(data.crewData) && data.crewData.length > 0) {
      score += Math.min(data.crewData.length, 5); // Max 5 points for crew
      totalFields += 5;
    }
    
    const confidence = totalFields > 0 ? (score / totalFields) * 100 : 0;
    console.log(`📊 Confidence calculation: ${score}/${totalFields} = ${confidence.toFixed(1)}%`);
    
    return Math.round(confidence);
  }

  /**
   * Get processing method descriptions
   */
  getProcessingMethods() {
    return this.processingMethods;
  }
}

export default new IntelligentUploadService();
