/**
 * Image Preprocessing Service for OCR Enhancement
 * Handles image quality improvement before OCR processing
 */

class ImagePreprocessingService {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
  }

  /**
   * Preprocess image to improve OCR quality
   * @param {File} file - Image file to preprocess
   * @returns {Promise<File>} - Preprocessed image file
   */
  async preprocessImage(file) {
    console.log('🖼️ Starting image preprocessing for OCR enhancement...');
    
    try {
      // Create image element
      const img = await this.createImageElement(file);
      
      // Apply preprocessing filters
      const processedCanvas = await this.applyPreprocessingFilters(img);
      
      // Convert back to file
      const processedFile = await this.canvasToFile(processedCanvas, file.name);
      
      console.log('✅ Image preprocessing completed');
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
   * Apply preprocessing filters to improve OCR
   */
  async applyPreprocessingFilters(img) {
    console.log('🔧 Applying preprocessing filters...');
    
    // Set canvas dimensions
    this.canvas.width = img.width;
    this.canvas.height = img.height;
    
    // Draw original image
    this.ctx.drawImage(img, 0, 0);
    
    // Get image data
    const imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
    const data = imageData.data;
    
    // Apply filters
    this.applyContrastEnhancement(data);
    this.applyNoiseReduction(data);
    this.applySharpening(data);
    this.applyBinarization(data);
    
    // Put processed data back
    this.ctx.putImageData(imageData, 0, 0);
    
    console.log('✅ Preprocessing filters applied');
    return this.canvas;
  }

  /**
   * Enhance contrast for better text visibility
   */
  applyContrastEnhancement(data) {
    console.log('🔆 Applying contrast enhancement...');
    
    const contrast = 1.5; // Increase contrast by 50%
    const brightness = 10; // Slight brightness increase
    
    for (let i = 0; i < data.length; i += 4) {
      // Apply contrast and brightness
      data[i] = Math.min(255, Math.max(0, (data[i] - 128) * contrast + 128 + brightness));     // R
      data[i + 1] = Math.min(255, Math.max(0, (data[i + 1] - 128) * contrast + 128 + brightness)); // G
      data[i + 2] = Math.min(255, Math.max(0, (data[i + 2] - 128) * contrast + 128 + brightness)); // B
    }
  }

  /**
   * Reduce noise and artifacts
   */
  applyNoiseReduction(data) {
    console.log('🔇 Applying noise reduction...');
    
    // Simple median filter for noise reduction
    const width = this.canvas.width;
    const height = this.canvas.height;
    const tempData = new Uint8ClampedArray(data);
    
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        
        // Get surrounding pixels
        const pixels = [];
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const pixelIdx = ((y + dy) * width + (x + dx)) * 4;
            pixels.push(tempData[pixelIdx]); // R channel
          }
        }
        
        // Apply median filter
        pixels.sort((a, b) => a - b);
        data[idx] = pixels[4]; // Median value
        data[idx + 1] = pixels[4]; // G
        data[idx + 2] = pixels[4]; // B
      }
    }
  }

  /**
   * Apply sharpening filter
   */
  applySharpening(data) {
    console.log('⚡ Applying sharpening filter...');
    
    const kernel = [
      [0, -1, 0],
      [-1, 5, -1],
      [0, -1, 0]
    ];
    
    const width = this.canvas.width;
    const height = this.canvas.height;
    const tempData = new Uint8ClampedArray(data);
    
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let r = 0, g = 0, b = 0;
        
        // Apply kernel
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
   * Apply binarization (black and white conversion)
   */
  applyBinarization(data) {
    console.log('⚫ Applying binarization...');
    
    // Calculate threshold using Otsu's method
    const threshold = this.calculateOtsuThreshold(data);
    
    for (let i = 0; i < data.length; i += 4) {
      // Convert to grayscale
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      
      // Apply threshold
      const binary = gray > threshold ? 255 : 0;
      
      data[i] = binary;     // R
      data[i + 1] = binary; // G
      data[i + 2] = binary; // B
    }
  }

  /**
   * Calculate Otsu's threshold for binarization
   */
  calculateOtsuThreshold(data) {
    const histogram = new Array(256).fill(0);
    
    // Build histogram
    for (let i = 0; i < data.length; i += 4) {
      const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      histogram[gray]++;
    }
    
    // Calculate Otsu's threshold
    let total = data.length / 4;
    let sum = 0;
    for (let i = 0; i < 256; i++) {
      sum += i * histogram[i];
    }
    
    let sumB = 0;
    let wB = 0;
    let wF = 0;
    let varMax = 0;
    let threshold = 0;
    
    for (let t = 0; t < 256; t++) {
      wB += histogram[t];
      if (wB === 0) continue;
      
      wF = total - wB;
      if (wF === 0) break;
      
      sumB += t * histogram[t];
      
      let mB = sumB / wB;
      let mF = (sum - sumB) / wF;
      
      let varBetween = wB * wF * (mB - mF) * (mB - mF);
      
      if (varBetween > varMax) {
        varMax = varBetween;
        threshold = t;
      }
    }
    
    return threshold;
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
   * Detect if image needs preprocessing
   */
  needsPreprocessing(file) {
    // Always preprocess for better OCR results
    console.log('🔍 Image preprocessing enabled for all images');
    return true;
  }
}

export default ImagePreprocessingService;
