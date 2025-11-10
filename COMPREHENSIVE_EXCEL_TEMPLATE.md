# Comprehensive Excel Template for Vessel Registration

To automatically populate ALL fields in the vessel registration form, your Excel file should include the following columns:

## Step 1: Basic Information
- **VESSEL_NAME** - Name of the vessel
- **VESSEL_TYPE** - Type of vessel (LCT, MV, MTUG, BARGE, etc.)
- **IMO_NUMBER** - IMO number (7 digits)
- **COMPANY_OWNER** - Company or owner name
- **CONTACT_NUMBER** - Contact phone number
- **MASTER** - Master's name
- **CHIEF_ENGINEER** - Chief engineer's name

## Step 2: General Particulars
- **GROSS_TONNAGE** - Gross tonnage
- **NET_TONNAGE** - Net tonnage
- **LENGTH** - Length overall
- **YEAR_BUILT** - Year built
- **PLACE_BUILT** - Place of construction
- **BUILDER** - Shipyard/builder name
- **HOMEPORT** - Home port
- **FLAG_STATE** - Flag state
- **HULL_MATERIAL** - Hull material
- **NUMBER_OF_ENGINE** - Number of engines
- **KILOWATT** - Engine power in kW
- **AUTHORIZED_CREW** - Authorized crew size
- **PASSENGER_ACCOMMODATION** - Passenger accommodation

## Step 3: Manning Requirements
- **MINIMUM_CREW** - Minimum crew required
- **MAXIMUM_CREW** - Maximum crew allowed
- **CREW_QUALIFICATIONS** - Required qualifications

## Step 4: Certificates
- **CERTIFICATE_TYPE** - Type of certificate
- **CERTIFICATE_NUMBER** - Certificate number
- **CERTIFICATE_ISSUE_DATE** - Issue date
- **CERTIFICATE_EXPIRY_DATE** - Expiry date
- **CERTIFICATE_ISSUING_AUTHORITY** - Issuing authority

## Step 5: Officers & Crew
- **CREW_NAME** - Crew member name
- **CREW_POSITION** - Position/rank
- **CREW_CERTIFICATE_NUMBER** - Certificate number
- **CREW_CERTIFICATE_EXPIRY** - Certificate expiry date
- **CREW_NATIONALITY** - Nationality

## Example Excel Structure:

| VESSEL_NAME | VESSEL_TYPE | IMO_NUMBER | COMPANY_OWNER | CONTACT_NUMBER | MASTER | CHIEF_ENGINEER | GROSS_TONNAGE | NET_TONNAGE | LENGTH | YEAR_BUILT | PLACE_BUILT | BUILDER | HOMEPORT | FLAG_STATE | HULL_MATERIAL | NUMBER_OF_ENGINE | KILOWATT | AUTHORIZED_CREW | PASSENGER_ACCOMMODATION | MINIMUM_CREW | MAXIMUM_CREW | CREW_QUALIFICATIONS | CERTIFICATE_TYPE | CERTIFICATE_NUMBER | CERTIFICATE_ISSUE_DATE | CERTIFICATE_EXPIRY_DATE | CERTIFICATE_ISSUING_AUTHORITY | CREW_NAME | CREW_POSITION | CREW_CERTIFICATE_NUMBER | CREW_CERTIFICATE_EXPIRY | CREW_NATIONALITY |
|-------------|-------------|------------|---------------|----------------|--------|----------------|---------------|-------------|--------|------------|-------------|---------|----------|------------|---------------|-----------------|----------|-----------------|-------------------------|--------------|--------------|-------------------|------------------|-------------------|------------------------|-------------------------|----------------------------|-----------|---------------|------------------------|------------------------|------------------|
| POSEIDON 41 | LCT | 1234567 | PRIMARY TRIDENT SOLUTIONS INC | 0926-456-2464 | CAPT CRESENCIO T. LAGUNA | JOHN DOE | 500 | 300 | 50 | 2020 | PHILIPPINES | ABC SHIPYARD | MANILA | PHILIPPINES | STEEL | 2 | 1000 | 10 | 0 | 5 | 15 | STCW | COC | COC123456 | 2023-01-01 | 2025-01-01 | MARINA | CAPT CRESENCIO T. LAGUNA | MASTER | MASTER123 | 2025-12-31 | FILIPINO |

## Notes:
- Each row represents one vessel
- For multiple crew members, create additional rows with the same vessel data but different crew information
- For multiple certificates, create additional rows with the same vessel data but different certificate information
- Date formats should be YYYY-MM-DD
- Leave fields empty if data is not available
