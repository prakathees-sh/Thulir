import { closeDatabase, initializeDatabase } from './index.js';
import { findTNPCBZone } from '../utils/tnRegions.js';

// These are directory entries, not public drop-off confirmations. Coordinates
// and opening hours are intentionally absent; public_dropoff remains false.
const SOURCE = 'https://tnpcb.gov.in/PDF/Updates/Whats_New/Recyclers_Directory_2025.pdf';
const LISTINGS = [
  { name:'Jayachandran Plastics LLP', district:'Coimbatore', facility_type:'recycler_listing', accepted:['Plastic Waste'], address:'No.18, Rangasamy Road, R.S.Puram, Coimbatore, Tamilnadu- 641002', contact:'Krishnaprakash, CEO · 9994439995 · krishnaprakash@jcplastics.net' },
  { name:'Aer Worldwide India Pvt Ltd', district:'Chennai', facility_type:'recycler_listing', accepted:['Electronic Waste'], address:'SF No. 2B, 2C, 2D, 2E, Elanthanjeri Village, Thiruvottiyur Taluk, Chennai District', contact:'Jeevan Kumar · 9940105999, 9500274594 · jkumar@aerworldwide.com' },
  { name:'Earth Sense Recycle Private Limited', district:'Chengalpattu', facility_type:'recycler_listing', accepted:['Electronic Waste'], address:'Survey No.247, Thenmelpakkam Village, Kattan Kulathur Panchayat Union, Chengalpattu District - 603204', contact:'John Robert S · 9566099352 · john@earthsense.in' },
  { name:'GS Industries', district:'Cuddalore', facility_type:'recycler_listing', accepted:['Plastic Waste'], address:'169, Mahatma Gandhi Road, Vadalur', contact:'A Gnanaprakasam · 9442279287 · gsindustries14@outlook.com' },
  { name:'Meenakshi Polymers', district:'Madurai', facility_type:'recycler_listing', accepted:['Plastic Waste'], address:'C/8, Sidco Industrial Estate, K.Pudur, Madurai', contact:'T Baskar · 9789513711 · meenakshipolymer@yahoo.co.in' },
  { name:'Manisha Poly Packs', district:'Salem', facility_type:'recycler_listing', accepted:['Plastic Waste'], address:'506/1, Block -2, Surudhi Garden, A K V Industrial Complex, A K V Nagar, Sivathapuram Post, Salem', contact:'Bharath Jain · 9791907466 · j.mahaveerjain24@gmail.com' },
  { name:'Trichy Metals and Alloys Private Limited', district:'Tiruchirappalli', facility_type:'recycler_listing', accepted:['Battery Waste'], address:'Sf No.536/2A, Kariamanickam Road, Thathamangalam Village, S.Pudur, Samayapuram 621 112', contact:'S Sivakumar · 9894069996 · trichymetals@yahoo.com' },
  { name:'Sathva Recyclers And Reclaimers LLP', district:'Tirunelveli', facility_type:'recycler_listing', accepted:['Plastic Waste'], address:'B-30, SIPCOT Industrial Growth Centre, Gangaikondan', contact:'Ramkumar S · 8111818668 · sathvallp@gmail.com' },
  { name:'S Rafi Plastics', district:'Vellore', facility_type:'recycler_listing', accepted:['Plastic Waste'], address:'T.S. No. 1493/2, Vadavellore Village, Vellore Taluk, Vellore District', contact:'Rafi Ahmed · 8300016677 · balu0072010@gmail.com' },
  { name:'Rohith Plastic Industries', district:'Erode', facility_type:'recycler_listing', accepted:['Plastic Waste'], address:'15A, Bhavani Main Road, Konavaikkal, Suriyampalayam Village, Mettunasuvanpalayam, Erode-638316', contact:'Rohith Bafna · 8807792940 · rohithplastic@gmail.com' },
  { name:'Sai Sri Waste Management Pvt Ltd', district:'Namakkal', facility_type:'recycler_listing', accepted:['Electronic Waste'], address:'S.F.No.443/1B2,443/2A, Padaveedu village, Kumarapalayam Taluk, Namakkal District', contact:'M Ranjani · 9942429447 · saisriwaste@gmail.com' },
  { name:'Thirumala Industries', district:'Karur', facility_type:'recycler_listing', accepted:['Used Oil'], address:'Plot No. 78, SIDCO Industrial Estate, SF No. 562pt, Athur Village, Manmangalam Taluk, Karur District', contact:'R Santhi · 7708005322 · thirumalaindustriesti@gmail.com' },
];

const db = initializeDatabase();
const insert = db.prepare(`INSERT INTO facilities(name,type,address,latitude,longitude,accepted_materials,opening_hours,contact_info,state,district,city,region_zone,facility_type,public_dropoff,verification_status,source_url,last_verified_at,is_demo,status,approval_status,is_active) SELECT @name,'recycling_center',@address,NULL,NULL,@materials,NULL,@contact,'Tamil Nadu',@district,NULL,@zone,@facilityType,0,'directory_listed',@source,NULL,0,'operational','approved',1 WHERE NOT EXISTS(SELECT 1 FROM facilities WHERE name=@name AND source_url=@source)`);
const run = db.transaction(() => { for (const item of LISTINGS) insert.run({ name:item.name, address:item.address, materials:JSON.stringify(item.accepted), contact:item.contact, district:item.district, zone:findTNPCBZone(item.district), facilityType:item.facility_type, source:SOURCE }); });
run();
console.log(`Loaded ${LISTINGS.length} TNPCB directory listings (not confirmed public drop-off facilities). Karur has a directory recycler listing but no verified public-access site in this dataset.`);
closeDatabase();
