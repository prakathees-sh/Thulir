import { closeDatabase, initializeDatabase } from './index.js';
import { findTNPCBZone } from '../utils/tnRegions.js';

// One approximate district-headquarters map point per district. These are
// geographic demo anchors only, not facility addresses or verified venues.
// Names/city headquarters follow the Government of Tamil Nadu district list;
// coordinates are representative town-centre points for map presentation.
const DISTRICT_SITES = [
  ['Karur', 'Karur', 10.9601, 78.0766, ['Organic Waste']],
  ['Tiruchirappalli', 'Tiruchirappalli', 10.7905, 78.7047, ['Paper and Cardboard']],
  ['Erode', 'Erode', 11.3410, 77.7172, ['Plastic Waste']],
  ['Namakkal', 'Namakkal', 11.2189, 78.1677, ['Hazardous Waste']],
  ['Salem', 'Salem', 11.6643, 78.1460, ['Electronic Waste']],
  ['Ariyalur', 'Ariyalur', 11.1401, 79.0786, ['Organic Waste']],
  ['Chengalpattu', 'Chengalpattu', 12.6819, 79.9888, ['Paper and Cardboard']],
  ['Chennai', 'Chennai', 13.0827, 80.2707, ['Plastic Waste']],
  ['Coimbatore', 'Coimbatore', 11.0168, 76.9558, ['Electronic Waste']],
  ['Cuddalore', 'Cuddalore', 11.7480, 79.7714, ['Hazardous Waste']],
  ['Dharmapuri', 'Dharmapuri', 12.1211, 78.1582, ['Organic Waste', 'Paper and Cardboard']],
  ['Dindigul', 'Dindigul', 10.3673, 77.9803, ['Plastic Waste', 'Electronic Waste']],
  ['Kallakurichi', 'Kallakurichi', 11.7401, 78.9597, ['Organic Waste']],
  ['Kancheepuram', 'Kancheepuram', 12.8342, 79.7036, ['Paper and Cardboard', 'Plastic Waste']],
  ['Kanniyakumari', 'Nagercoil', 8.1833, 77.4119, ['Hazardous Waste']],
  ['Krishnagiri', 'Krishnagiri', 12.5186, 78.2137, ['Electronic Waste', 'Plastic Waste']],
  ['Madurai', 'Madurai', 9.9252, 78.1198, ['Organic Waste', 'Paper and Cardboard']],
  ['Mayiladuthurai', 'Mayiladuthurai', 11.1018, 79.6528, ['Plastic Waste']],
  ['Nagapattinam', 'Nagapattinam', 10.7672, 79.8449, ['Electronic Waste']],
  ['Perambalur', 'Perambalur', 11.2342, 78.8807, ['Organic Waste', 'Hazardous Waste']],
  ['Pudukkottai', 'Pudukkottai', 10.3797, 78.8208, ['Paper and Cardboard']],
  ['Ramanathapuram', 'Ramanathapuram', 9.3639, 78.8395, ['Plastic Waste', 'Hazardous Waste']],
  ['Ranipet', 'Ranipet', 12.9273, 79.3333, ['Electronic Waste']],
  ['Sivaganga', 'Sivaganga', 9.8433, 78.4809, ['Organic Waste']],
  ['Tenkasi', 'Tenkasi', 8.9597, 77.3152, ['Paper and Cardboard', 'Plastic Waste']],
  ['Thanjavur', 'Thanjavur', 10.7870, 79.1378, ['Organic Waste']],
  ['Theni', 'Theni', 10.0104, 77.4768, ['Electronic Waste', 'Hazardous Waste']],
  ['The Nilgiris', 'Udhagamandalam', 11.4064, 76.6932, ['Paper and Cardboard']],
  ['Thoothukudi', 'Thoothukudi', 8.7642, 78.1348, ['Plastic Waste']],
  ['Tirunelveli', 'Tirunelveli', 8.7139, 77.7567, ['Electronic Waste']],
  ['Tiruppur', 'Tiruppur', 11.1085, 77.3411, ['Hazardous Waste', 'Paper and Cardboard']],
  ['Tiruvallur', 'Tiruvallur', 13.1439, 79.9088, ['Organic Waste', 'Plastic Waste']],
  ['Tiruvannamalai', 'Tiruvannamalai', 12.2253, 79.0747, ['Paper and Cardboard']],
  ['Tiruvarur', 'Tiruvarur', 10.7724, 79.6368, ['Organic Waste']],
  ['Tirupathur', 'Tirupathur', 12.4960, 78.5690, ['Electronic Waste', 'Plastic Waste']],
  ['Vellore', 'Vellore', 12.9165, 79.1325, ['Hazardous Waste']],
  ['Viluppuram', 'Viluppuram', 11.9401, 79.4861, ['Paper and Cardboard', 'Organic Waste']],
  ['Virudhunagar', 'Virudhunagar', 9.5680, 77.9624, ['Plastic Waste', 'Electronic Waste']],
];

const db = initializeDatabase();
const insert = db.prepare(`
  INSERT INTO facilities (
    name, type, address, latitude, longitude, accepted_materials, status,
    state, district, city, region_zone, facility_type, public_dropoff,
    verification_status, is_demo, approval_status, is_active
  )
  SELECT @name, 'drop_off_point', @address, @latitude, @longitude, @materials,
    'operational', 'Tamil Nadu', @district, @city, @regionZone, 'drop_off_point',
    0, 'unverified', 1, 'approved', 1
  WHERE NOT EXISTS (
    SELECT 1 FROM facilities WHERE is_demo = 1 AND state = 'Tamil Nadu' AND district = @district
  )
`);
const run = db.transaction(() => {
  for (const [district, city, latitude, longitude, materials] of DISTRICT_SITES) {
    insert.run({
      name: `Demo drop-off site — ${district}`,
      address: `Approximate district-headquarters map point · ${city}, Tamil Nadu`,
      latitude,
      longitude,
      materials: JSON.stringify(materials),
      district,
      city,
      regionZone: findTNPCBZone(district),
    });
  }
});
run();
const count = db.prepare("SELECT COUNT(*) AS count FROM facilities WHERE is_demo = 1 AND state = 'Tamil Nadu'").get().count;
console.log(`Tamil Nadu district demo sites available: ${count}/38. No site was marked verified or publicly accessible.`);
closeDatabase();
