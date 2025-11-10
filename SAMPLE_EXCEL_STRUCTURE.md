# Excel File Structure for Vessel Data Upload

To ensure your Excel file is properly parsed and the form is pre-filled, use these column headers:

## Required Columns (at least one of each category):

### Vessel Identification
- **Vessel Name** (or "Name", "Ship Name", "Vessel")
- **IMO Number** (or "IMO", "IMO No", "IMO No.")

### Vessel Details
- **Vessel Type** (or "Type", "Type of Vessel")
- **Company/Owner** (or "Company", "Owner", "Company Owner")
- **Master** (or "Captain", "Master Name")
- **Chief Engineer** (or "Chief Eng")

### Contact Information
- **Contact Number** (or "Contact", "Phone", "Mobile")

### Physical Characteristics
- **Gross Tonnage** (or "Tonnage", "GT")
- **Length** (or "LOA", "Length Overall")
- **Year Built** (or "Built", "Year")

### Optional Columns
- **Net Tonnage** (or "NT")
- **Place Built** (or "Place of Construction", "Built At")
- **Builder** (or "Shipyard", "Constructed By")
- **Homeport** (or "Home Port", "Port of Registry")
- **Flag State** (or "Flag", "Nationality")
- **Hull Material** (or "Material")
- **Number of Engines** (or "Engines", "Engine Count")
- **Kilowatt** (or "KW", "Power", "Engine Power")
- **Authorized Crew** (or "Crew", "Crew Size")
- **Passenger Accommodation** (or "Passengers")

## Sample Excel Structure:

| Vessel Name | IMO Number | Vessel Type | Company/Owner | Master | Chief Engineer | Contact Number | Gross Tonnage | Length | Year Built |
|-------------|------------|-------------|---------------|--------|----------------|----------------|---------------|--------|------------|
| MV Guardian | 1234567    | Cargo Ship  | ABC Shipping  | John Doe | Jane Smith | +63 912 345 6789 | 5000 | 120m | 2020 |

## Notes:
- Column headers are case-insensitive
- You can use underscores instead of spaces (e.g., "vessel_name" instead of "vessel name")
- Only the first row of data will be used for vessel information
- If you have multiple vessels, create separate files or use the first row only
- Empty cells will be ignored

## Testing:
1. Create an Excel file with the above structure
2. Upload it through the dashboard
3. Check the browser console (F12) for debugging information
4. The form should be pre-filled with your data
