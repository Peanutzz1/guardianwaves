/**
 * Enhanced Image Preprocessing Service for OCR
 * Optimized for photocopies and low-quality documents
 */

class EnhancedImagePreprocessingService {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
  }

  /**
   * Preprocess image to improve OCR quality
   * @param {File} file - Image file to preprocess
   * @param {boolean} fastMode - Use fast mode for better performance
   * @returns {Promise<File>} - Preprocessed image file
   */
  async preprocessImage(file, fastMode = false) {
    console.log('🖼️ Starting enhanced image preprocessing for OCR...');
    console.log('📁 Processing file:', file.name, 'Size:', file.size, 'Type:', file.type);
    console.log('⚡ Fast mode:', fastMode);
    
    try {
      // Create image element
      const img = await this.createImageElement(file);
      console.log('🖼️ Image element created, dimensions:', img.width, 'x', img.height);
      
      let processedCanvas;
      if (fastMode) {
        // Apply lightweight preprocessing for SIRB files
        processedCanvas = await this.applyFastPreprocessing(img);
        console.log('⚡ Fast preprocessing applied');
      } else if (file.name.toLowerCase().includes('screenshot') || file.name.toLowerCase().includes('screen')) {
        // Apply gentle preprocessing for screenshots
        processedCanvas = await this.applyGentlePreprocessing(img);
        console.log('🔧 Gentle preprocessing applied');
      } else {
        // Apply aggressive preprocessing for photocopies
        processedCanvas = await this.applyAggressivePreprocessing(img);
        console.log('🔧 Aggressive preprocessing applied');
      }
      
      // Convert back to file
      const processedFile = await this.canvasToFile(processedCanvas, file.name);
      console.log('📁 Processed file created, size:', processedFile.size);
      
      console.log('✅ Enhanced image preprocessing completed');
      return processedFile;
      
    } catch (error) {
      console.error('❌ Image preprocessing failed:', error);
      return file; // Return original file if preprocessing fails
    }
  }

  /**
   * Create image element from file
   */
  async createImageElement(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  /**
   * Apply fast preprocessing for SIRB files (optimized for performance)
   */
  async applyFastPreprocessing(img) {
    console.log('⚡ Applying fast preprocessing filters for SIRB files...');
    
    // Minimal scaling for SIRB files (they're usually already good quality)
    const scaleFactor = 1.2; // Minimal scaling
    const newWidth = img.width * scaleFactor;
    const newHeight = img.height * scaleFactor;
    
    console.log(`📏 Fast scaling image from ${img.width}x${img.height} to ${newWidth}x${newHeight}`);
    
    // Set canvas dimensions to scaled size
    this.canvas.width = newWidth;
    this.canvas.height = newHeight;
    
    // Draw scaled image
    this.ctx.drawImage(img, 0, 0, newWidth, newHeight);
    
    // Get image data
    const imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
    const data = imageData.data;
    
    // Apply only essential preprocessing steps for speed
    this.applyBasicContrastEnhancement(data);
    this.applyLightNoiseReduction(data);
    
    // Put processed data back
    this.ctx.putImageData(imageData, 0, 0);
    
    console.log('⚡ Fast preprocessing completed');
    return this.canvas;
  }

  /**
   * Apply gentle preprocessing filters for high-quality screenshots
   */
  async applyGentlePreprocessing(img) {
    console.log('🔧 Applying gentle preprocessing filters for screenshot...');
    
    // Minimal scaling for Tesseract.js optimization
    const scaleFactor = 1.2; // Very light scaling
    const newWidth = img.width * scaleFactor;
    const newHeight = img.height * scaleFactor;
    
    console.log(`📏 Gentle scaling from ${img.width}x${img.height} to ${newWidth}x${newHeight}`);
    
    // Set canvas dimensions to scaled size
    this.canvas.width = newWidth;
    this.canvas.height = newHeight;
    
    // Draw scaled image
    this.ctx.drawImage(img, 0, 0, newWidth, newHeight);
    
    // Get image data
    const imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
    const data = imageData.data;
    
    // Apply only light contrast enhancement (no noise reduction, no binarization)
    this.applyLightContrastEnhancement(data);
    
    // Put processed data back
    this.ctx.putImageData(imageData, 0, 0);
    
    console.log('✅ Gentle preprocessing filters applied');
    return this.canvas;
  }

  /**
   * Apply light contrast enhancement for screenshots
   */
  applyLightContrastEnhancement(data) {
    console.log('🔆 Applying light contrast enhancement...');
    
    const contrast = 1.2; // Very light contrast
    const brightness = 10; // Minimal brightness increase
    
    for (let i = 0; i < data.length; i += 4) {
      // Apply very light contrast and brightness
      data[i] = Math.min(255, Math.max(0, (data[i] - 128) * contrast + 128 + brightness));     // Red
      data[i + 1] = Math.min(255, Math.max(0, (data[i + 1] - 128) * contrast + 128 + brightness)); // Green
      data[i + 2] = Math.min(255, Math.max(0, (data[i + 2] - 128) * contrast + 128 + brightness)); // Blue
      // Alpha channel (data[i + 3]) remains unchanged
    }
  }

  /**
   * Apply aggressive preprocessing filters for photocopies
   */
  async applyAggressivePreprocessing(img) {
    console.log('🔧 Applying aggressive preprocessing filters...');
    
    // Scale up image moderately for better OCR (Tesseract works better with larger images)
    const scaleFactor = 1.5; // Scale up by 1.5x (less aggressive)
    const newWidth = img.width * scaleFactor;
    const newHeight = img.height * scaleFactor;
    
    console.log(`📏 Scaling image from ${img.width}x${img.height} to ${newWidth}x${newHeight}`);
    
    // Set canvas dimensions to scaled size
    this.canvas.width = newWidth;
    this.canvas.height = newHeight;
    
    // Draw scaled image
    this.ctx.drawImage(img, 0, 0, newWidth, newHeight);
    
    // Get image data
    const imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
    const data = imageData.data;
    
    // Apply multiple preprocessing steps
    this.applyAggressiveContrastEnhancement(data);
    this.applyAdvancedNoiseReduction(data);
    this.applyMorphologicalOperations(data);
    this.applyAdaptiveBinarization(data);
    
    // Apply additional sharpening after binarization
    this.applySharpening(data);
    
    // Put processed data back
    this.ctx.putImageData(imageData, 0, 0);
    
    console.log('✅ Aggressive preprocessing filters applied');
    return this.canvas;
  }

  /**
   * Apply aggressive contrast enhancement
   */
  applyAggressiveContrastEnhancement(data) {
    console.log('🔆 Applying moderate contrast enhancement...');
    
    const contrast = 2.0; // Moderate contrast for photocopies
    const brightness = 20; // Moderate brightness increase
    
    for (let i = 0; i < data.length; i += 4) {
      // Apply moderate contrast and brightness
      data[i] = Math.min(255, Math.max(0, (data[i] - 128) * contrast + 128 + brightness));     // R
      data[i + 1] = Math.min(255, Math.max(0, (data[i + 1] - 128) * contrast + 128 + brightness)); // G
      data[i + 2] = Math.min(255, Math.max(0, (data[i + 2] - 128) * contrast + 128 + brightness)); // B
    }
  }

  /**
   * Apply advanced noise reduction
   */
  applyAdvancedNoiseReduction(data) {
    console.log('🔇 Applying advanced noise reduction...');
    
    const width = this.canvas.width;
    const height = this.canvas.height;
    const tempData = new Uint8ClampedArray(data);
    
    // Apply Gaussian blur for noise reduction
    for (let y = 2; y < height - 2; y++) {
      for (let x = 2; x < width - 2; x++) {
        let r = 0, g = 0, b = 0;
        
        // Gaussian kernel
        const kernel = [
          [1, 4, 6, 4, 1],
          [4, 16, 24, 16, 4],
          [6, 24, 36, 24, 6],
          [4, 16, 24, 16, 4],
          [1, 4, 6, 4, 1]
        ];
        
        for (let ky = 0; ky < 5; ky++) {
          for (let kx = 0; kx < 5; kx++) {
            const pixelIdx = ((y + ky - 2) * width + (x + kx - 2)) * 4;
            const weight = kernel[ky][kx];
            
            r += tempData[pixelIdx] * weight;
            g += tempData[pixelIdx + 1] * weight;
            b += tempData[pixelIdx + 2] * weight;
          }
        }
        
        const idx = (y * width + x) * 4;
        data[idx] = Math.min(255, Math.max(0, r / 256));
        data[idx + 1] = Math.min(255, Math.max(0, g / 256));
        data[idx + 2] = Math.min(255, Math.max(0, b / 256));
      }
    }
  }

  /**
   * Apply morphological operations (erosion/dilation)
   */
  applyMorphologicalOperations(data) {
    console.log('🔧 Applying light morphological operations...');
    
    const width = this.canvas.width;
    const height = this.canvas.height;
    const tempData = new Uint8ClampedArray(data);
    
    // Convert to grayscale first
    for (let i = 0; i < data.length; i += 4) {
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
    }
    
    // Apply light erosion to remove small noise (smaller kernel)
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        let minVal = 255;
        
        // Check smaller 3x3 neighborhood
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const neighborIdx = ((y + dy) * width + (x + dx)) * 4;
            minVal = Math.min(minVal, tempData[neighborIdx]);
          }
        }
        
        data[idx] = minVal;
        data[idx + 1] = minVal;
        data[idx + 2] = minVal;
      }
    }
    
    // Skip dilation to avoid over-thickening text
    console.log('🔧 Light morphological operations completed');
  }

  /**
   * Apply adaptive binarization
   */
  applyAdaptiveBinarization(data) {
    console.log('⚫ Applying adaptive binarization...');
    
    const width = this.canvas.width;
    const height = this.canvas.height;
    
    // Calculate adaptive threshold for each region
    const blockSize = 32; // 32x32 pixel blocks
    
    for (let blockY = 0; blockY < height; blockY += blockSize) {
      for (let blockX = 0; blockX < width; blockX += blockSize) {
        // Calculate local threshold for this block
        let sum = 0;
        let count = 0;
        
        for (let y = blockY; y < Math.min(blockY + blockSize, height); y++) {
          for (let x = blockX; x < Math.min(blockX + blockSize, width); x++) {
            const idx = (y * width + x) * 4;
            sum += data[idx]; // Use R channel (grayscale)
            count++;
          }
        }
        
        const localThreshold = sum / count;
        const adaptiveThreshold = localThreshold * 0.9; // Higher threshold for better text preservation
        
        // Apply threshold to this block
        for (let y = blockY; y < Math.min(blockY + blockSize, height); y++) {
          for (let x = blockX; x < Math.min(blockX + blockSize, width); x++) {
            const idx = (y * width + x) * 4;
            const binary = data[idx] > adaptiveThreshold ? 255 : 0;
            
            data[idx] = binary;     // R
            data[idx + 1] = binary; // G
            data[idx + 2] = binary; // B
          }
        }
      }
    }
  }

  /**
   * Apply sharpening filter after binarization
   */
  applySharpening(data) {
    console.log('⚡ Applying light sharpening filter...');
    
    const width = this.canvas.width;
    const height = this.canvas.height;
    const tempData = new Uint8ClampedArray(data);
    
    // Light sharpening kernel (less aggressive)
    const kernel = [
      [0, -0.5, 0],
      [-0.5, 3, -0.5],
      [0, -0.5, 0]
    ];
    
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let r = 0, g = 0, b = 0;
        
        for (let ky = 0; ky < 3; ky++) {
          for (let kx = 0; kx < 3; kx++) {
            const pixelIdx = ((y + ky - 1) * width + (x + kx - 1)) * 4;
            const weight = kernel[ky][kx];
            
            r += tempData[pixelIdx] * weight;
            g += tempData[pixelIdx + 1] * weight;
            b += tempData[pixelIdx + 2] * weight;
          }
        }
        
        const idx = (y * width + x) * 4;
        data[idx] = Math.min(255, Math.max(0, r));
        data[idx + 1] = Math.min(255, Math.max(0, g));
        data[idx + 2] = Math.min(255, Math.max(0, b));
      }
    }
  }

  /**
   * Convert canvas to file
   */
  async canvasToFile(canvas, filename) {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        const file = new File([blob], filename, { type: 'image/jpeg' });
        resolve(file);
      }, 'image/jpeg', 0.95);
    });
  }

  /**
   * Apply basic contrast enhancement (faster than aggressive version)
   */
  applyBasicContrastEnhancement(data) {
    console.log('⚡ Applying basic contrast enhancement...');
    
    // Simple contrast enhancement with lower intensity
    const contrast = 1.2; // Lower contrast factor for speed
    const brightness = 10; // Lower brightness adjustment
    
    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.min(255, Math.max(0, (data[i] - 128) * contrast + 128 + brightness));
      data[i + 1] = Math.min(255, Math.max(0, (data[i + 1] - 128) * contrast + 128 + brightness));
      data[i + 2] = Math.min(255, Math.max(0, (data[i + 2] - 128) * contrast + 128 + brightness));
    }
  }

  /**
   * Apply light noise reduction (faster than advanced version)
   */
  applyLightNoiseReduction(data) {
    console.log('⚡ Applying light noise reduction...');
    
    // Simple 3x3 Gaussian blur with lower intensity
    const tempData = new Uint8ClampedArray(data);
    const width = Math.sqrt(data.length / 4);
    const height = width;
    
    const kernel = [
      [1, 2, 1],
      [2, 4, 2],
      [1, 2, 1]
    ];
    
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let r = 0, g = 0, b = 0;
        
        for (let ky = 0; ky < 3; ky++) {
          for (let kx = 0; kx < 3; kx++) {
            const pixelIdx = ((y + ky - 1) * width + (x + kx - 1)) * 4;
            const weight = kernel[ky][kx];
            
            r += tempData[pixelIdx] * weight;
            g += tempData[pixelIdx + 1] * weight;
            b += tempData[pixelIdx + 2] * weight;
          }
        }
        
        const idx = (y * width + x) * 4;
        data[idx] = r / 16; // Divide by kernel sum
        data[idx + 1] = g / 16;
        data[idx + 2] = b / 16;
      }
    }
  }

  /**
   * Check if preprocessing is needed based on file characteristics
   */
  needsPreprocessing(file) {
    console.log('🔍 Checking if preprocessing is needed...');
    console.log('📁 File details:', {
      name: file.name,
      size: file.size,
      type: file.type
    });
    
    // Smart preprocessing decision based on file characteristics
    const fileSizeMB = file.size / (1024 * 1024);
    const fileName = file.name.toLowerCase();
    
    // Screenshots: Apply gentle preprocessing for OCR optimization
    // Tesseract.js works better with some preprocessing even on high-quality images
    if (fileName.includes('screenshot') || fileName.includes('screen')) {
      console.log('🔍 Applying gentle preprocessing for screenshot (Tesseract.js optimization)');
      return true;
    }
    
    // Skip preprocessing for large, high-quality files
    if (fileSizeMB > 0.6) {
      console.log('🔍 Skipping preprocessing for large, high-quality file');
      return false;
    }
    
    // Apply preprocessing for photocopies and small files
    if (fileSizeMB < 0.5 || fileName.includes('copy') || fileName.includes('scan')) {
      console.log('🔍 Applying preprocessing for photocopy or small file');
      return true;
    }
    
    // Default: skip preprocessing for medium-sized files
    console.log('🔍 Skipping preprocessing for medium-quality image');
    return false;
  }
}

export default EnhancedImagePreprocessingService;
