import { closeDatabase, initializeDatabase } from './index.js';

// Every record is fictional and explicitly marked demo. Coordinates are approximate
// city-centre map anchors, not offices or real service boundaries.
const DEMOS = [
  ['Karur','Karur',10.9601,78.0766], ['Trichy','Tiruchirappalli',10.7905,78.7047],
  ['Coimbatore','Coimbatore',11.0168,76.9558], ['Chennai','Chennai',13.0827,80.2707],
  ['Erode','Erode',11.3410,77.7172], ['Namakkal','Namakkal',11.2189,78.1677],
  ['Salem','Salem',11.6643,78.1460], ['Madurai','Madurai',9.9252,78.1198],
];
const db = initializeDatabase();
const insert = db.prepare(`INSERT INTO organizations(name,type,address,latitude,longitude,district,wards,service_districts,service_area_name,service_radius_km,supported_categories,supported_activities,operating_hours,availability,is_active,is_demo,verification_status) SELECT @name,@type,@address,@latitude,@longitude,@district,'[]',@serviceDistricts,@serviceArea,25,@categories,@activities,'Demonstration schedule: weekdays 09:00–17:00','available',1,1,'demo' WHERE NOT EXISTS(SELECT 1 FROM organizations WHERE name=@name)`);
const add = db.transaction(() => {
  for (const [city,district,latitude,longitude] of DEMOS) {
    const serviceDistricts = JSON.stringify([district]);
    insert.run({ name:`Simulated ${city} Municipal Service (Demo)`,type:'municipality',address:`Simulated city-centre marker, ${city}, Tamil Nadu`,latitude,longitude,district,serviceDistricts,serviceArea:`${district} demonstration service area`,categories:'[]',activities:'Simulated municipal report review and collection coordination' });
    insert.run({ name:`Simulated ${city} Environmental Network (Demo)`,type:'ngo',address:`Simulated city-centre marker, ${city}, Tamil Nadu`,latitude:latitude+0.01,longitude:longitude+0.01,district,serviceDistricts,serviceArea:`${district} demonstration service area`,categories:JSON.stringify(['Plastic Waste','Organic Waste','Electronic Waste','Construction Waste','Mixed Waste']),activities:'Simulated environmental education, cleanup and recycling coordination' });
  }
});
add();
console.log('Seeded simulated organisation profiles for Karur, Trichy, Coimbatore, Chennai, Erode, Namakkal, Salem and Madurai. These are not partners or real service providers.');
closeDatabase();
