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
export const TN_DISTRICTS = Object.values(TNPCB_ZONES).flat().sort((a,b)=>a.localeCompare(b));
