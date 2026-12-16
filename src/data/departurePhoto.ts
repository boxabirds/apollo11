// NASA/JSC, Hasselblad magazine N, 250 mm. The crop is in unscaled
// source pixels. Keep this exposure separate from the two gallery views.
// See docs/audit/blue-marble.md for the coastal fit and its limitations.
export const departurePhoto={
  id:'AS11-36-5337',date:'16 July 1969',title:'Across the Pacific',
  src:'world/as11-36-5337.jpg',crop:[1341,1206,2560],
  x:1279.99,y:1280.11,r:1244.88,lat:11.636,lon:-129.44,roll:-15.274,distance:96024592,
  detail:'Follow the west coast of North America down to the long peninsula of Baja California. A bank of clouds curls over the Pacific.'
} as const

// Longitude matching gives an estimated exposure, not a shutter timestamp.
// Seconds after launch, metres from the centre in departurePhoto, degrees
// throughout. The fitted scan axis and live trajectory differ by 0.19°.
export const departureGeometry={
  get:10*3600+12,diameter:7.617,
  sunLat:21.272397,sunLon:-171.545474,
  phase:41.381,flightPhase:41.319,
  // Sun components on the scan's right, up and observer axes.
  filmSun:[-.6596201,.0436787,.7503289]
} as const
