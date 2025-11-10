# Firestore Indexes Required for Vessel Audit Logs

## How to Create These Indexes

### Method 1: Click the Error Link (Easiest)
When you see the error message in the console with a link, click it. This will automatically create the required index in Firebase Console.

### Method 2: Manual Creation
Go to Firebase Console → Firestore → Indexes → Create Index

---

## Index #1: vesselId + category + action + timestamp
**Collection ID:** `system_logs`

**Fields to index:**
1. `vesselId` → Ascending
2. `category` → Ascending  
3. `action` → Ascending
4. `timestamp` → Descending

**Query scope:** Collection

---

## Index #2: vesselId + category + timestamp
**Collection ID:** `system_logs`

**Fields to index:**
1. `vesselId` → Ascending
2. `category` → Ascending
3. `timestamp` → Descending

**Query scope:** Collection

---

## Index #3: vesselId + action + timestamp
**Collection ID:** `system_logs`

**Fields to index:**
1. `vesselId` → Ascending
2. `action` → Ascending
3. `timestamp` → Descending

**Query scope:** Collection

---

## Index #4: vesselId + timestamp (✅ You have this one!)
**Collection ID:** `system_logs`

**Fields to index:**
1. `vesselId` → Ascending
2. `timestamp` → Descending

**Query scope:** Collection

---

## Index #5: category + action + timestamp
**Collection ID:** `system_logs`

**Fields to index:**
1. `category` → Ascending
2. `action` → Ascending
3. `timestamp` → Descending

**Query scope:** Collection

---

## Index #6: category + timestamp
**Collection ID:** `system_logs`

**Fields to index:**
1. `category` → Ascending
2. `timestamp` → Descending

**Query scope:** Collection

---

## Index #7: action + timestamp
**Collection ID:** `system_logs`

**Fields to index:**
1. `action` → Ascending
2. `timestamp` → Descending

**Query scope:** Collection

---

## Index #8: timestamp only
**Collection ID:** `system_logs`

**Fields to index:**
1. `timestamp` → Descending

**Query scope:** Collection

---

## Quick Steps to Create Each Index:

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project
3. Navigate to Firestore → Indexes
4. Click "Create Index"
5. Enter Collection ID: `system_logs`
6. Click "Add field" for each field
7. Set field names and ordering (Ascending/Descending)
8. Click "Create"

**Note:** Indexes typically take 1-5 minutes to build. You can refresh the page to check build status.
