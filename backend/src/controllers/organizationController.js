import { getDatabase } from '../db/index.js';
import { execute, selectAll, selectOne, withTransaction } from '../db/query.js';
import { AppError } from '../middleware/errorHandler.js';
import { getEligibleWorkersForReport } from './workforceController.js';

export const distanceKm = (a, b) => {
  const rad = (v) => (Number(v) * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};
export const recommendNearbyFacilities = (report, records, radiusKm) => records.map((f) => ({
  id:f.id, name:f.name, address:f.address || '', latitude:f.latitude, longitude:f.longitude,
  acceptedMaterials:jsonArray(f.accepted_materials), openingHours:f.opening_hours || '',
  contactInfo:f.contact_info || '', district:f.district || '', regionZone:f.region_zone || '',
  public_dropoff:f.public_dropoff, verification_status:f.verification_status,
  approval_status:f.approval_status, is_active:f.is_active, status:f.status,
  distanceKm:distanceKm(report,f),
})).filter((f) => f.public_dropoff && f.verification_status === 'verified' && f.approval_status === 'approved' && f.is_active === 1 && f.status === 'operational' && Number.isFinite(Number(f.latitude)) && Number.isFinite(Number(f.longitude)) && f.acceptedMaterials.includes(report.category) && f.distanceKm <= radiusKm).sort((a,b)=>a.distanceKm-b.distanceKm);
const jsonArray = (value) => { try { const result = JSON.parse(value || '[]'); return Array.isArray(result) ? result : []; } catch { return []; } };
const insideBoundary = (geojson, point) => {
  try {
    let geometry = JSON.parse(geojson);
    if (geometry.type === 'Feature') geometry = geometry.geometry;
    const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
    return polygons.some((polygon) => {
      const ring = polygon?.[0];
      if (!Array.isArray(ring)) return false;
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
        if (((yi > point.latitude) !== (yj > point.latitude)) && point.longitude < ((xj - xi) * (point.latitude - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    });
  } catch { return false; }
};
const mapOrg = (row) => ({ id: row.id, name: row.name, type: row.type, contactEmail: row.contact_email, contactPhone: row.contact_phone, address: row.address, latitude: row.latitude, longitude: row.longitude, district: row.district || '', wards: jsonArray(row.wards), serviceDistricts: jsonArray(row.service_districts), serviceAreaName: row.service_area_name, serviceRadiusKm: row.service_radius_km, boundaryGeojson: row.boundary_geojson || '', supportedCategories: jsonArray(row.supported_categories), supportedActivities: row.supported_activities || '', operatingHours: row.operating_hours || '', availability: row.availability, verificationStatus: row.verification_status || (row.is_demo ? 'demo' : 'unverified'), isVerified: row.verification_status === 'verified', isActive: Boolean(row.is_active), isDemo: Boolean(row.is_demo) });

export const recommendForReport = async (db, report, radius = 25) => {
  const point = { latitude: report.latitude, longitude: report.longitude };
  const rows = await selectAll(db, "SELECT * FROM organizations WHERE is_active = 1 AND verification_status IN ('verified','demo')");
  const reportDistrict = String(report.district || '').trim().toLowerCase();
  const reportWard = String(report.ward || '').trim().toLowerCase();
  const municipalities = rows.filter((o) => o.type === 'municipality' && o.availability !== 'unavailable' && (!jsonArray(o.supported_categories).length || jsonArray(o.supported_categories).includes(report.category))).map((o) => {
    const boundary = o.boundary_geojson && insideBoundary(o.boundary_geojson, point);
    const distance = distanceKm(point, o);
    const approximate = !o.boundary_geojson;
    const districts = [...jsonArray(o.service_districts), ...(o.district ? [o.district] : [])].map((d) => d.toLowerCase());
    const districtMatch = Boolean(reportDistrict && districts.includes(reportDistrict));
    const wardMatch = Boolean(reportWard && jsonArray(o.wards).some((w) => w.toLowerCase() === reportWard));
    const jurisdictionScore = boundary ? 3 : (wardMatch || districtMatch) ? 2 : 0;
    const withinApproximateArea = approximate && (!reportDistrict || !districts.length) && distance <= Number(o.service_radius_km);
    return { ...mapOrg(o), distanceKm: distance, boundaryMatch: Boolean(boundary), districtMatch, wardMatch, approximate: !boundary && !districtMatch && !wardMatch, jurisdictionScore, reason: boundary ? `Report falls within ${o.service_area_name || o.name} jurisdiction.` : wardMatch ? `Ward ${report.ward} is listed in this organisation's service area.` : districtMatch ? `${report.district} is listed in this organisation's service area.` : withinApproximateArea ? `Approximate service-radius match (${Number(o.service_radius_km)} km); no jurisdiction boundary is configured.` : null };
  }).filter((o) => o.boundaryMatch || o.districtMatch || o.wardMatch || (o.approximate && o.distanceKm <= Number(o.serviceRadiusKm))).sort((a,b) => b.jurisdictionScore-a.jurisdictionScore || (a.availability === 'available' ? 0 : 1)-(b.availability === 'available' ? 0 : 1) || a.distanceKm-b.distanceKm);
  const ngos = rows.filter((o) => o.type === 'ngo' && o.availability !== 'unavailable').map((o) => {
    const districts = [...jsonArray(o.service_districts), ...(o.district ? [o.district] : [])].map((d) => d.toLowerCase());
    const districtMatch = Boolean(reportDistrict && districts.includes(reportDistrict));
    const wardMatch = Boolean(reportWard && jsonArray(o.wards).some((w) => w.toLowerCase() === reportWard));
    return { ...mapOrg(o), districtMatch, wardMatch, jurisdictionScore: (wardMatch || districtMatch) ? 2 : 0, distanceKm: distanceKm(point, o) };
  }).filter((o) => o.supportedCategories.includes(report.category) && (o.districtMatch || o.wardMatch || o.distanceKm <= Math.min(radius, o.serviceRadiusKm))).sort((a,b) => b.jurisdictionScore-a.jurisdictionScore || (a.availability === 'available' ? 0 : 1)-(b.availability === 'available' ? 0 : 1) || a.distanceKm-b.distanceKm);
  return { municipality: municipalities[0] || null, municipalities, ngos, approximate: !municipalities[0] || municipalities[0].approximate };
};

export const getAdminRecommendations = async (req, res, next) => { try {
  const db = getDatabase(); const report = await selectOne(db, 'SELECT id, category, latitude, longitude, district, ward FROM waste_reports WHERE id = ?', [Number(req.params.id)]);
  if (!report) throw new AppError('Report not found.', 404, 'NOT_FOUND');
  if (req.baseUrl === '/api/reports' && !await selectOne(db, 'SELECT id FROM waste_reports WHERE id=? AND citizen_id=?', [report.id, req.user.id])) throw new AppError('You do not have permission to view this report.', 403, 'FORBIDDEN');
  const radius = Math.min(250, Math.max(1, Number(req.query.radius) || 25));
  const facilities = recommendNearbyFacilities(report, await selectAll(db, 'SELECT * FROM facilities'), radius);
  res.json({ organizations: await recommendForReport(db, report, radius), facilities, workers: await getEligibleWorkersForReport(db, report), radiusKm: radius });
} catch (e) { next(e); } };

export const listOrganizationRequests = async (req, res, next) => { try {
  const db = getDatabase(); const orgId = req.user.organizationId;
  if (!orgId || !await selectOne(db, 'SELECT id FROM organizations WHERE id = ? AND is_active = 1', [orgId])) throw new AppError('Organization account is not linked to an active organization.', 403, 'FORBIDDEN');
  const rows = await selectAll(db, `SELECT q.*, o.name organization_name, o.type organization_type, r.category, r.description, r.latitude, r.longitude, r.image_path, r.status report_status FROM organization_requests q JOIN organizations o ON o.id=q.organization_id JOIN waste_reports r ON r.id=q.report_id WHERE q.organization_id=? ORDER BY q.created_at DESC`, [orgId]);
  res.json({ requests: rows.map((r) => ({ id:r.id, reportId:r.report_id, organizationName:r.organization_name, organizationType:r.organization_type, category:r.category, description:r.description, latitude:r.latitude, longitude:r.longitude, imagePath:r.image_path, reportStatus:r.report_status, message:r.request_message, status:r.status, responseNote:r.response_note, createdAt:r.created_at, respondedAt:r.responded_at })) });
} catch (e) { next(e); } };

export const respondToOrganizationRequest = async (req, res, next) => { try {
  const { status, responseNote = '' } = req.body || {};
  if (!['accepted','rejected','in_progress','completed'].includes(status)) throw new AppError('Invalid request status.', 400, 'VALIDATION_ERROR');
  const db = getDatabase(); const current = await selectOne(db, 'SELECT * FROM organization_requests WHERE id=? AND organization_id=?', [Number(req.params.id), req.user.organizationId]);
  if (!current) throw new AppError('Organization request not found.', 404, 'NOT_FOUND');
  if (status === 'in_progress' && !['accepted','in_progress'].includes(current.status)) throw new AppError('Accept this request before starting work.', 409, 'INVALID_TRANSITION');
  if (status === 'completed' && !['accepted','in_progress'].includes(current.status)) throw new AppError('Only accepted requests can be completed.', 409, 'INVALID_TRANSITION');
  const now = new Date().toISOString(); await withTransaction(db, async () => {
    await execute(db,`UPDATE organization_requests SET status=?, response_note=?, responded_by=?, responded_at=?, updated_at=?, completed_at=CASE WHEN ?='completed' THEN ? ELSE completed_at END WHERE id=?`,[status, String(responseNote).slice(0,1000), req.user.id, now, now, status, now, current.id]);
    await execute(db,`INSERT INTO notifications(user_id, related_report_id, type, title, message) VALUES (?, ?, 'report_update', ?, ?)`,[current.requested_by, current.report_id, 'Organization request updated', `Request #${current.id} was ${status}.`]);
    await execute(db,`INSERT INTO report_status_history(report_id,from_status,to_status,action,note,performed_by) SELECT id,status,status,'organization_request_'||?, ?, ? FROM waste_reports WHERE id=?`,[status, `Organization request #${current.id}: ${String(responseNote).slice(0,900)}`, req.user.id, current.report_id]);
  });
  res.json({ message: `Request ${status}.`, request: await selectOne(db, 'SELECT * FROM organization_requests WHERE id=?', [current.id]) });
} catch(e) { next(e); } };

export const sendOrganizationRequests = async (req, res, next) => { try {
  const reportId = Number(req.params.id); const { organizationIds, message = '' } = req.body || {};
  if (!Array.isArray(organizationIds) || !organizationIds.length) throw new AppError('Select at least one organization.', 400, 'VALIDATION_ERROR');
  const db = getDatabase(); const report = await selectOne(db, 'SELECT id FROM waste_reports WHERE id=?', [reportId]);
  if (!report) throw new AppError('Report not found.', 404, 'NOT_FOUND');
  const created = await withTransaction(db, async () => { const ids = [];
    for (const rawId of organizationIds) {
    const id = Number(rawId); const org = await selectOne(db,'SELECT id FROM organizations WHERE id=? AND is_active=1',[id]);
    if (!org) throw new AppError('Selected organization is unavailable.', 400, 'VALIDATION_ERROR');
    const prior = await selectOne(db,"SELECT id FROM organization_requests WHERE report_id=? AND organization_id=? AND status!='cancelled'",[reportId,id]);
    if (prior) throw new AppError(`An active request already exists for organization ${id}.`, 409, 'DUPLICATE_REQUEST');
    const result = await execute(db,`INSERT INTO organization_requests(report_id,organization_id,requested_by,request_message) VALUES (?,?,?,?)`,[reportId,id,req.user.id,String(message).slice(0,1000)]);
    await execute(db,`INSERT INTO notifications(user_id,related_report_id,type,title,message) SELECT id,?,'report_update','New Thulir demonstration request',? FROM users WHERE organization_id=? AND role='organization' AND status='active'`,[reportId,`A request for report #${reportId} is available in Thulir.`,id]);
    await execute(db,`INSERT INTO report_status_history(report_id,from_status,to_status,action,note,performed_by) SELECT id,status,status,'organization_request_sent',?,? FROM waste_reports WHERE id=?`,[`Request #${result.lastInsertRowid} sent to organization ${id}.`,req.user.id,reportId]);
    ids.push(result.lastInsertRowid);
  } return ids; });
  res.status(201).json({ message: 'Organisation request(s) created in Thulir.', requestIds: created });
} catch(e) { next(e); } };

export const listAdminOrganizations = async (_req,res,next) => { try { res.json({ organizations:(await selectAll(getDatabase(),'SELECT * FROM organizations ORDER BY type,name')).map(mapOrg) }); } catch(e) { next(e); } };

const validateOrganization = (body, existing = null) => {
  const value = { ...(existing || {}), ...body };
  if (!['municipality','ngo'].includes(value.type)) throw new AppError('Organization type must be municipality or ngo.',400,'VALIDATION_ERROR');
  const name = String(value.name || '').trim();
  const latitude = Number(value.latitude); const longitude = Number(value.longitude);
  if (name.length < 3) throw new AppError('Organization name is required.',400,'VALIDATION_ERROR');
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new AppError('Valid map coordinates are required.',400,'VALIDATION_ERROR');
  const availability = value.availability || 'available';
  if (!['available','busy','unavailable'].includes(availability)) throw new AppError('Invalid availability.',400,'VALIDATION_ERROR');
  const verificationStatus = value.verificationStatus ?? value.verification_status ?? existing?.verification_status ?? 'unverified';
  if (!['unverified','verified','rejected','demo'].includes(verificationStatus)) throw new AppError('Invalid verification status.',400,'VALIDATION_ERROR');
  let boundary = value.boundaryGeojson ?? value.boundary_geojson ?? null;
  if (boundary) { try { const parsed = typeof boundary === 'string' ? JSON.parse(boundary) : boundary; if (!['Polygon','MultiPolygon','Feature'].includes(parsed.type)) throw new Error(); boundary = JSON.stringify(parsed); } catch { throw new AppError('Service boundary must be valid GeoJSON.',400,'VALIDATION_ERROR'); } }
  const list = (candidate, previous) => Array.isArray(candidate) ? candidate.map((x)=>String(x).trim()).filter(Boolean) : typeof candidate === 'string' ? jsonArray(candidate) : previous ? jsonArray(previous) : [];
  return { name, type:value.type, contact_email:value.contactEmail ?? value.contact_email ?? null, contact_phone:value.contactPhone ?? value.contact_phone ?? null, address:value.address || null, latitude, longitude, district:value.district || null, wards:JSON.stringify(list(value.wards,existing?.wards)), service_districts:JSON.stringify(list(value.serviceDistricts ?? value.service_districts,existing?.service_districts)), service_area_name:value.serviceAreaName ?? value.service_area_name ?? null, service_radius_km:Math.min(500,Math.max(1,Number(value.serviceRadiusKm ?? value.service_radius_km) || 10)), boundary_geojson:boundary, supported_categories:JSON.stringify(list(value.supportedCategories ?? value.supported_categories,existing?.supported_categories)), supported_activities:value.supportedActivities ?? value.supported_activities ?? null, operating_hours:value.operatingHours ?? value.operating_hours ?? null, availability, is_active:value.isActive === undefined ? (existing?.is_active ?? 0) : value.isActive ? 1 : 0, is_demo:value.isDemo === undefined ? (existing?.is_demo ?? 0) : value.isDemo ? 1 : 0, verification_status:verificationStatus };
};

export const createOrganization = async (req,res,next) => { try { const data=validateOrganization(req.body||{}); const db=getDatabase(); const now=new Date().toISOString(); const result=await execute(db,`INSERT INTO organizations(name,type,contact_email,contact_phone,address,latitude,longitude,district,wards,service_districts,service_area_name,service_radius_km,boundary_geojson,supported_categories,supported_activities,operating_hours,availability,is_active,is_demo,verification_status,created_at,updated_at) VALUES (@name,@type,@contact_email,@contact_phone,@address,@latitude,@longitude,@district,@wards,@service_districts,@service_area_name,@service_radius_km,@boundary_geojson,@supported_categories,@supported_activities,@operating_hours,@availability,@is_active,@is_demo,@verification_status,@now,@now)`,{...data,now}); res.status(201).json({organization:mapOrg(await selectOne(db,'SELECT * FROM organizations WHERE id=?',[result.lastInsertRowid]))}); } catch(e){next(e);} };

export const updateOrganization = async (req,res,next) => { try { const db=getDatabase(); const id=Number(req.params.id); const existing=await selectOne(db,'SELECT * FROM organizations WHERE id=?',[id]); if(!existing) throw new AppError('Organization not found.',404,'NOT_FOUND'); const data=validateOrganization(req.body||{},existing); data.updated_at=new Date().toISOString(); data.id=id; await execute(db,`UPDATE organizations SET name=@name,type=@type,contact_email=@contact_email,contact_phone=@contact_phone,address=@address,latitude=@latitude,longitude=@longitude,district=@district,wards=@wards,service_districts=@service_districts,service_area_name=@service_area_name,service_radius_km=@service_radius_km,boundary_geojson=@boundary_geojson,supported_categories=@supported_categories,supported_activities=@supported_activities,operating_hours=@operating_hours,availability=@availability,is_active=@is_active,is_demo=@is_demo,verification_status=@verification_status,updated_at=@updated_at WHERE id=@id`,data); res.json({organization:mapOrg(await selectOne(db,'SELECT * FROM organizations WHERE id=?',[id]))}); } catch(e){next(e);} };
