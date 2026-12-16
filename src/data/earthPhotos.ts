// Original NASA scans. Pixel coordinates refer to the unresized crop.
// The equatorial limb, camera latitude, longitude and roll come from a
// perspective fit to mapped coastlines. See docs/audit/blue-marble.md.
export const earthPhotos={
  11:{
    id:'AS11-36-5355',date:'17 July 1969',title:'Earth from Columbia',
    src:'world/as11-36-5355.jpg',crop:[1509,1480,1296],
    x:656.72,y:646.81,r:631.7,lat:6.7146,lon:43.3285,roll:-22.15,distance:188426000,
    detail:'Look for the Red Sea between Africa and Arabia. To the east, night has already reached the Indian Ocean.'
  },
  17:{
    id:'AS17-148-22727',date:'7 December 1972',title:'The Blue Marble',
    src:'world/as17-148-22727.jpg',crop:[764,778,3072],
    x:1533.28,y:1537.15,r:1515.97,lat:-27.724,lon:37.50,roll:-.688,distance:35778000,
    detail:'Madagascar lies just off the coast of Africa. Below the swirling weather systems, the white cap is Antarctica.'
  }
} as const

export type EarthPhoto=keyof typeof earthPhotos
