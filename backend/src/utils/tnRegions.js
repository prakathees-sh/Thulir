export const TNPCB_ZONES = {
  Chennai: ['Chennai', 'Tiruvallur'],
  Chengalpattu: ['Chengalpattu', 'Kancheepuram'],
  Coimbatore: ['Coimbatore', 'The Nilgiris', 'Tiruppur'],
  Cuddalore: ['Cuddalore', 'Kallakurichi', 'Mayiladuthurai', 'Nagapattinam', 'Tiruvarur', 'Viluppuram'],
  Madurai: ['Dindigul', 'Madurai', 'Ramanathapuram', 'Sivagangai', 'Theni', 'Virudhunagar'],
  Salem: ['Dharmapuri', 'Erode', 'Namakkal', 'Salem'],
  Tiruchirappalli: ['Ariyalur', 'Karur', 'Perambalur', 'Pudukkottai', 'Thanjavur', 'Tiruchirappalli'],
  Tirunelveli: ['Kanniyakumari', 'Tenkasi', 'Thoothukudi', 'Tirunelveli'],
  Vellore: ['Krishnagiri', 'Ranipet', 'Tirupathur', 'Tiruvannamalai', 'Vellore'],
};

const normalizeDistrict = (district = '') => String(district).trim().toLocaleLowerCase('en').replace(/[.\s_-]/g, '');
export const findTNPCBZone = (district) => {
  const key = normalizeDistrict(district);
  for (const [zone, districts] of Object.entries(TNPCB_ZONES)) {
    if (districts.some((candidate) => normalizeDistrict(candidate) === key)) return zone;
  }
  return null;
};
export const getTNDistricts = () => Object.values(TNPCB_ZONES).flat().sort((a, b) => a.localeCompare(b));
