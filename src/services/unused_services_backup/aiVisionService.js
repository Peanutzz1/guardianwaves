/**
 * AI Vision Service for Document Understanding
 * Uses AI to visually analyze and extract data from vessel documents
 */

import { VESSEL_TYPES } from '../models/VesselTypes';

class AIVisionService {
  constructor() {
    this.apiKey = process.env.REACT_APP_OPENAI_API_KEY;
  }

  /**
   * Convert Excel file to image and analyze with AI Vision
   */
  async processExcelWithVision(file) {
    try {
      console.log('🖼️ Converting Excel to image for AI vision analysis...');
      
      // Convert Excel to image using html2canvas
      const imageDataUrl = await this.convertExcelToImage(file);
      
      // Analyze with AI Vision
      const extractedData = await this.analyzeWithAIVision(imageDataUrl);
      
      return extractedData;
    } catch (error) {
      console.error('AI Vision processing failed:', error);
      throw error;
    }
  }

  /**
   * Convert Excel file to image
   */
  async convertExcelToImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          // Import xlsx dynamically
          const XLSX = await import('xlsx');
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          
          // Convert to HTML table
          const htmlTable = XLSX.utils.sheet_to_html(worksheet, { 
            header: '',
            raw: false,
            dateNF: 'yyyy-mm-dd'
          });
          
          // Create a temporary container
          const tempDiv = document.createElement('div');
          tempDiv.innerHTML = htmlTable;
          tempDiv.style.position = 'absolute';
          tempDiv.style.left = '-9999px';
          tempDiv.style.top = '-9999px';
          tempDiv.style.width = '800px';
          tempDiv.style.backgroundColor = 'white';
          tempDiv.style.padding = '20px';
          tempDiv.style.fontFamily = 'Arial, sans-serif';
          tempDiv.style.fontSize = '12px';
          
          // Style the table
          const table = tempDiv.querySelector('table');
          if (table) {
            table.style.borderCollapse = 'collapse';
            table.style.width = '100%';
            table.style.border = '1px solid #ccc';
            
            // Style all cells
            const cells = table.querySelectorAll('td, th');
            cells.forEach(cell => {
              cell.style.border = '1px solid #ccc';
              cell.style.padding = '8px';
              cell.style.textAlign = 'left';
            });
          }
          
          document.body.appendChild(tempDiv);
          
          // Convert to image using html2canvas
          const html2canvas = await import('html2canvas');
          const canvas = await html2canvas.default(tempDiv, {
            width: 800,
            height: 600,
            scale: 2,
            backgroundColor: 'white'
          });
          
          // Clean up
          document.body.removeChild(tempDiv);
          
          // Convert to data URL
          const dataUrl = canvas.toDataURL('image/png');
          resolve(dataUrl);
        } catch (error) {
          reject(error);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }

  /**
   * Analyze image with AI Vision
   */
  async analyzeWithAIVision(imageDataUrl) {
    if (!this.apiKey) {
      throw new Error('OpenAI API key not configured');
    }

    try {
      console.log('🤖 Analyzing document with AI Vision...');
      
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4-vision-preview',
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: `Analyze this vessel document and extract all relevant information. Focus on:

1. VESSEL INFORMATION:
   - Vessel Name
   - IMO Number
   - Vessel Type (map to: ${VESSEL_TYPES.join(', ')})
   - Master Name
   - Chief Engineer
   - Contact Number
   - Company/Owner

2. GENERAL PARTICULARS:
   - Type of Ship
   - Gross Tonnage
   - Net Tonnage
   - Place of Built
   - Year Built
   - Builder
   - Length (in meters)
   - Homeport
   - Hull Material
   - Number of Engine
   - Kilowatt

3. CREW INFORMATION:
   - Extract all crew members with their positions, nationalities, licenses, and expiry dates

Return the data in this exact JSON format:
{
  "vesselData": {
    "vesselName": "string",
    "imoNumber": "string",
    "vesselType": "string",
    "master": "string",
    "chiefEngineer": "string",
    "contactNumber": "string",
    "companyOwner": "string",
    "typeOfShip": "string",
    "grossTonnage": "string",
    "netTonnage": "string",
    "placeBuilt": "string",
    "yearBuilt": "string",
    "builder": "string",
    "length": "string",
    "homeport": "string",
    "hullMaterial": "string",
    "numberOfEngine": "string",
    "kilowatt": "string"
  },
  "crewData": [
    {
      "name": "string",
      "position": "string",
      "nationality": "string",
      "license": "string",
      "expiry": "string"
    }
  ]
}

Be very accurate and only extract data that you can clearly see in the document.`
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: imageDataUrl
                  }
                }
              ]
            }
          ],
          max_tokens: 2000,
          temperature: 0.1
        })
      });

      if (!response.ok) {
        throw new Error(`AI Vision API error: ${response.status}`);
      }

      const data = await response.json();
      const content = data.choices[0].message.content;
      
      console.log('🤖 AI Vision response:', content);
      
      // Parse JSON response
      try {
        const extractedData = JSON.parse(content);
        console.log('✅ AI Vision extraction successful:', extractedData);
        return extractedData;
      } catch (parseError) {
        console.error('Failed to parse AI response:', parseError);
        throw new Error('AI returned invalid JSON format');
      }
    } catch (error) {
      console.error('AI Vision analysis failed:', error);
      throw error;
    }
  }

  /**
   * Check if AI Vision is available
   */
  isAvailable() {
    return !!this.apiKey;
  }
}

export default new AIVisionService();
