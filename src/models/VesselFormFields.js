export const GENERAL_PARTICULARS_FIELDS = [
  {
    row: 1,
    fields: [
      {
        id: 'typeOfShip',
        label: 'TYPE OF SHIP',
        type: 'text',
        defaultValue: 'CARGO',
        disabled: true
      },
      {
        id: 'grossTonnage',
        label: 'GROSS TONNAGE',
        type: 'number',
        min: 0,
        step: '0.01',
        required: true
      },
      {
        id: 'netTonnage',
        label: 'NET TONNAGE',
        type: 'number',
        min: 0,
        step: '0.01',
        required: true
      }
    ]
  },
  {
    row: 2,
    fields: [
      {
        id: 'placeBuilt',
        label: 'PLACE OF BUILT',
        type: 'text',
        required: true
      },
      {
        id: 'yearBuilt',
        label: 'YEAR BUILT',
        type: 'number',
        min: 1800,
        max: new Date().getFullYear(),
        required: true
      },
      {
        id: 'builder',
        label: 'BUILDER',
        type: 'text',
        required: true
      }
    ]
  },
  {
    row: 3,
    fields: [
      {
        id: 'length',
        label: 'LENGTH (METER)',
        type: 'number',
        min: 0,
        step: '0.01',
        required: true
      },
      {
        id: 'homeport',
        label: 'HOMEPORT',
        type: 'text',
        required: true
      },
      {
        id: 'hullMaterial',
        label: 'HULL MATERIAL',
        type: 'text',
        defaultValue: 'STEEL',
        disabled: true
      }
    ]
  },
  {
    row: 4,
    fields: [
      {
        id: 'numberOfEngine',
        label: 'NUMBER OF ENGINE',
        type: 'number',
        min: 1,
        step: '1',
        defaultValue: '1',
        required: true
      },
      {
        id: 'kilowatt',
        label: 'KILOWATT',
        type: 'number',
        min: 0,
        step: '0.01',
        required: true
      }
    ]
  }
];
