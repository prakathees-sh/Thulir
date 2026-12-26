import { getDatabase } from '../db/index.js';
import { execute, selectAll, selectOne, withTransaction } from '../db/query.js';
import { AppError } from '../middleware/errorHandler.js';
import { ALLOWED_CATEGORIES } from './reportController.js';
import { findTNPCBZone } from '../utils/tnRegions.js';
import { createFacilityReceiptReward } from '../services/rewards.js';

const ALLOWED_TYPES = new Set([
  'recycling_center',
  'transfer_station',
  'compost_hub',
  'drop_off_point',
  'landfill',
]);

const ALLOWED_STATUSES = new Set(['operational', 'maintenance', 'closed']);
const ALLOWED_FACILITY_TYPES = new Set(['resource_recovery_centre','recycling_centre','e_waste_collection_centre','composting_centre','drop_off_point','transfer_station','landfill','recycler_listing']);
const VERIFICATION_STATUSES = new Set(['unverified','directory_listed','verified','rejected']);
const APPROVAL_STATUSES = new Set(['pending','approved','rejected']);

const parseCoordinate = (value, min, max) => {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    return null;
  }
  return num;
};

const parseMaterials = (raw) => {
  if (Array.isArray(raw)) {
    return raw.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((item) => typeof item === 'string' && item.trim());
      }
    } catch {
      return raw
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return [];
};

const mapFacility = (row) => ({
  id: row.id,
  name: row.name,
  type: row.type,
  address: row.address || '',
  latitude: row.latitude,
  longitude: row.longitude,
  acceptedMaterials: parseMaterials(row.accepted_materials),
  openingHours: row.opening_hours || '',
  status: row.status,
  contactInfo: row.contact_info || '',
  isActive: row.is_active !== 0,
  approvalStatus: row.approval_status || 'approved',
  state: row.state || '', district: row.district || '', city: row.city || '', regionZone: row.region_zone || '',
  facilityType: row.facility_type || row.type || 'recycling_centre', publicDropoff: Boolean(row.public_dropoff),
  verificationStatus: row.verification_status || 'unverified', sourceUrl: row.source_url || '', lastVerifiedAt: row.last_verified_at || null,
  isDemo: Boolean(row.is_demo),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  openingDays: row.opening_days || '',
  temporaryClosureReason: row.temporary_closure_reason || '',
  expectedReopeningAt: row.expected_reopening_at || null,
  capacityKg: row.capacity_kg ?? null,
  capacityAvailableKg: row.capacity_available_kg ?? null,
  capacityKnown: row.capacity_kg !== null && row.capacity_kg !== undefined,
  capacityAvailableKnown: row.capacity_available_kg !== null && row.capacity_available_kg !== undefined,
  availabilityStatus: row.is_active === 0 ? 'inactive' : row.status === 'closed' ? 'temporarily_closed' : row.capacity_available_kg == null ? 'unknown' : row.capacity_available_kg <= 0 ? 'limited' : 'available',
});

const parseFacilityId = (raw) => {
  const id = Number.parseInt(raw, 10);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError('Invalid facility ID.', 400, 'VALIDATION_ERROR');
  }
  return id;
};

const validateFacilityPayload = (body, { partial = false } = {}) => {
  const out = {};

  if (!partial || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 3) {
      throw new AppError('Site name must be at least 3 characters.', 400, 'VALIDATION_ERROR');
    }
    out.name = name;
  }

  if (!partial || body.type !== undefined) {
    const type = typeof body.type === 'string' ? body.type.trim() : 'drop_off_point';
    if (!ALLOWED_TYPES.has(type)) {
      throw new AppError('Invalid site type.', 400, 'VALIDATION_ERROR');
    }
    out.type = type;
  }

  if (!partial || body.address !== undefined) {
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    if (address.length < 5) {
      throw new AppError('Address must be at least 5 characters.', 400, 'VALIDATION_ERROR');
    }
    out.address = address;
  }

  if (!partial || body.acceptedMaterials !== undefined) {
    const materials = [...new Set(parseMaterials(body.acceptedMaterials))];
    const allowedFacilityMaterials = new Set([...ALLOWED_CATEGORIES, 'Paper and Cardboard', 'Battery Waste', 'Used Oil']);
    if (materials.some((material) => !allowedFacilityMaterials.has(material))) throw new AppError('One or more accepted materials are not supported.', 400, 'VALIDATION_ERROR');
    out.acceptedMaterials = materials;
  }

  if (!partial || body.openingHours !== undefined) {
    const hours = typeof body.openingHours === 'string' ? body.openingHours.trim() : '';
    out.openingHours = hours || null;
  }
  for (const [key, column] of [['openingDays','opening_days'], ['temporaryClosureReason','temporary_closure_reason'], ['expectedReopeningAt','expected_reopening_at']]) {
    if (body[key] !== undefined || (!partial && key === 'openingDays')) out[column] = typeof body[key] === 'string' ? body[key].trim() || null : null;
  }
  for (const [key, column] of [['capacityKg','capacity_kg'], ['capacityAvailableKg','capacity_available_kg']]) {
    if (body[key] !== undefined || !partial) {
      const value = body[key] === '' || body[key] == null ? null : Number(body[key]);
      if (value !== null && (!Number.isFinite(value) || value < 0)) throw new AppError('Capacity must be a non-negative number or unknown.', 400, 'VALIDATION_ERROR');
      out[column] = value;
    }
  }

  if (!partial || body.status !== undefined) {
    const status = typeof body.status === 'string' ? body.status.trim() : 'operational';
    if (!ALLOWED_STATUSES.has(status)) {
      throw new AppError('Invalid operational status.', 400, 'VALIDATION_ERROR');
    }
    out.status = status;
  }

  for (const [key, column] of [['state','state'],['district','district'],['city','city'],['sourceUrl','source_url'],['lastVerifiedAt','last_verified_at'],['contactInfo','contact_info']]) {
    if (!partial || body[key] !== undefined) out[column] = typeof body[key] === 'string' ? body[key].trim() || null : null;
  }
  if (!partial || body.facilityType !== undefined) {
    const type = String(body.facilityType || 'recycling_centre').trim();
    if (!ALLOWED_FACILITY_TYPES.has(type)) throw new AppError('Invalid facility type.', 400, 'VALIDATION_ERROR');
    out.facility_type = type;
  }
  if (!partial || body.verificationStatus !== undefined) {
    const value = String(body.verificationStatus || 'unverified');
    if (!VERIFICATION_STATUSES.has(value)) throw new AppError('Invalid verification status.', 400, 'VALIDATION_ERROR');
    out.verification_status = value;
  }
  if (!partial || body.approvalStatus !== undefined) {
    const value = String(body.approvalStatus || 'pending');
    if (!APPROVAL_STATUSES.has(value)) throw new AppError('Invalid site approval status.', 400, 'VALIDATION_ERROR');
    out.approval_status = value;
  }
  if (!partial || body.publicDropoff !== undefined) out.public_dropoff = body.publicDropoff ? 1 : 0;
  if (!partial || body.isActive !== undefined) out.is_active = body.isActive === false ? 0 : 1;
  if (body.latitude !== undefined || !partial) out.latitude = parseCoordinate(body.latitude, -90, 90);
  if (body.longitude !== undefined || !partial) out.longitude = parseCoordinate(body.longitude, -180, 180);
  if ((out.latitude === null) !== (out.longitude === null)) throw new AppError('Latitude and longitude must both be provided or both be empty.', 400, 'VALIDATION_ERROR');
  if (out.public_dropoff && (out.verification_status === 'unverified' || out.verification_status === 'directory_listed')) throw new AppError('A public drop-off site must be verified before public access is enabled.', 400, 'VALIDATION_ERROR');
  if (out.public_dropoff && ((out.latitude ?? null) === null || (out.longitude ?? null) === null || !(out.acceptedMaterials || []).length)) throw new AppError('A public drop-off site requires verified coordinates and accepted materials.', 400, 'VALIDATION_ERROR');
  if (out.district) {
    const zone = findTNPCBZone(out.district);
    if (zone && body.regionZone && body.regionZone !== zone) throw new AppError('TNPCB recycler zone does not match the selected district.', 400, 'VALIDATION_ERROR');
    if (!partial || body.district !== undefined || body.regionZone !== undefined) out.region_zone = zone || (body.regionZone || null);
  } else if (body.district !== undefined || body.regionZone !== undefined) out.region_zone = body.regionZone || null;

  return out;
};

export const listPublicFacilities = async (req, res, next) => {
  try {
    const db = getDatabase();
    const { search = '', material = '', district = '', regionZone = '', latitude, longitude, radius } = req.query;
    const includeDemo = ['true', '1'].includes(String(req.query.demo || '').toLowerCase());

    const publicCondition = `status IN ('operational','closed') AND is_active = 1 AND approval_status = 'approved'
      AND public_dropoff = 1 AND verification_status = 'verified'
      AND latitude IS NOT NULL AND longitude IS NOT NULL`;
    const rows = includeDemo
      ? await selectAll(db, `SELECT * FROM facilities WHERE (${publicCondition}) OR
          (is_demo = 1 AND state = 'Tamil Nadu' AND status = 'operational' AND is_active = 1 AND approval_status = 'approved'
           AND latitude IS NOT NULL AND longitude IS NOT NULL)
          ORDER BY CASE WHEN is_demo = 1 AND district = 'Karur' THEN 0
                        WHEN is_demo = 1 AND district = 'Tiruchirappalli' THEN 1
                        WHEN is_demo = 1 AND district = 'Erode' THEN 2
                        WHEN is_demo = 1 AND district = 'Namakkal' THEN 3
                        WHEN is_demo = 1 AND district = 'Salem' THEN 4
                        ELSE 5 END, name ASC`)
      : await selectAll(db, `SELECT * FROM facilities WHERE ${publicCondition} ORDER BY name ASC`);

    let sites = rows.map(mapFacility);
    if (district) sites = sites.filter((site) => site.district.toLowerCase() === String(district).toLowerCase());
    if (regionZone) sites = sites.filter((site) => site.regionZone.toLowerCase() === String(regionZone).toLowerCase());

    const queryText = String(search).trim().toLowerCase();
    if (queryText) {
      sites = sites.filter(
        (site) =>
          site.name.toLowerCase().includes(queryText) ||
          site.address.toLowerCase().includes(queryText) ||
          site.acceptedMaterials.some((m) => m.toLowerCase().includes(queryText))
      );
    }

    if (material && material !== 'all') {
      sites = sites.filter((site) => site.acceptedMaterials.includes(material));
    }
    if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))) {
      const origin = { latitude:Number(latitude), longitude:Number(longitude) };
      const distance = (point) => { const rad=(x)=>x*Math.PI/180; const dLat=rad(point.latitude-origin.latitude); const dLng=rad(point.longitude-origin.longitude); const a=Math.sin(dLat/2)**2+Math.cos(rad(origin.latitude))*Math.cos(rad(point.latitude))*Math.sin(dLng/2)**2; return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a)); };
      sites = sites.map((site) => ({ ...site, distanceKm: distance(site) })).filter((site) => !Number.isFinite(Number(radius)) || site.distanceKm <= Math.max(1, Math.min(500, Number(radius)))).sort((a,b) => a.distanceKm-b.distanceKm);
    }

    let directoryListings = (await selectAll(db, "SELECT * FROM facilities WHERE is_active = 1 AND status = 'operational' AND approval_status = 'approved' AND verification_status = 'directory_listed'")).map(mapFacility);
    if (district) directoryListings = directoryListings.filter((site) => site.district.toLowerCase() === String(district).toLowerCase());
    if (regionZone) directoryListings = directoryListings.filter((site) => site.regionZone.toLowerCase() === String(regionZone).toLowerCase());
    if (material && material !== 'all') directoryListings = directoryListings.filter((site) => site.acceptedMaterials.includes(material));
    if (queryText) directoryListings = directoryListings.filter((site) => `${site.name} ${site.address} ${site.district}`.toLowerCase().includes(queryText));
    res.status(200).json({ facilities: sites, directoryListings });
  } catch (error) {
    next(error);
  }
};

export const listAdminFacilities = async (_req, res, next) => {
  try {
    const db = getDatabase();
    const rows = await selectAll(db,
        `SELECT *
         FROM facilities
         ORDER BY id DESC`
      );

    res.status(200).json({ facilities: rows.map(mapFacility) });
  } catch (error) {
    next(error);
  }
};

export const createFacility = async (req, res, next) => {
  try {
    const data = validateFacilityPayload(req.body || {}, { partial: false });
    if (data.public_dropoff && data.approval_status === 'approved' && data.verification_status !== 'verified') {
      throw new AppError('A public drop-off site must be verified before approval.', 400, 'VALIDATION_ERROR');
    }
    const db = getDatabase();
    const nowIso = new Date().toISOString();

    const result = await withTransaction(db, async () => {
      const created = await execute(db,
        `INSERT INTO facilities (
          name, type, address, latitude, longitude,
          accepted_materials, opening_hours, status, is_demo,
          state,district,city,region_zone,facility_type,public_dropoff,verification_status,source_url,last_verified_at,contact_info,is_active,
          approval_status,opening_days,temporary_closure_reason,expected_reopening_at,capacity_kg,capacity_available_kg,created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      , [
        data.name,
        data.type,
        data.address,
        data.latitude,
        data.longitude,
        JSON.stringify(data.acceptedMaterials),
        data.openingHours,
        data.status,
        data.state ?? null, data.district ?? null, data.city ?? null, data.region_zone ?? null,
        data.facility_type, data.public_dropoff || 0, data.verification_status,
        data.source_url ?? null, data.last_verified_at ?? null, data.contact_info ?? null, data.is_active,
        data.approval_status,
        data.opening_days ?? null, data.temporary_closure_reason ?? null, data.expected_reopening_at ?? null,
        data.capacity_kg ?? null, data.capacity_available_kg ?? null,
        nowIso,
        nowIso
      ]);
      await execute(db,'INSERT INTO facility_change_history(facility_id,actor_id,change_type,details_json,created_at) VALUES(?,?,?,?,?)',[Number(created.lastInsertRowid), req.user?.id ?? null, 'created', JSON.stringify(data), nowIso]);
      return selectOne(db,'SELECT * FROM facilities WHERE id = ?',[created.lastInsertRowid]);
    });
    res.status(201).json({
      message: 'Drop-off site created.',
      facility: mapFacility(result),
    });
  } catch (error) {
    next(error);
  }
};

export const updateFacility = async (req, res, next) => {
  try {
    const facilityId = parseFacilityId(req.params.id);
    const data = validateFacilityPayload(req.body || {}, { partial: true });
    const db = getDatabase();

    const existing = await selectOne(db,'SELECT * FROM facilities WHERE id = ?',[facilityId]);
    if (!existing) {
      throw new AppError('Drop-off site not found.', 404, 'NOT_FOUND');
    }

    // Partial updates must validate the final public-facing facility record,
    // not only fields repeated in the request body.
    const finalPublicDropoff = data.public_dropoff ?? existing.public_dropoff;
    const finalApprovalStatus = data.approval_status ?? existing.approval_status;
    const finalVerificationStatus = data.verification_status ?? existing.verification_status;
    const finalLatitude = data.latitude ?? existing.latitude;
    const finalLongitude = data.longitude ?? existing.longitude;
    const finalMaterials = data.acceptedMaterials ?? parseMaterials(existing.accepted_materials);
    if (finalPublicDropoff && finalVerificationStatus !== 'verified') {
      throw new AppError('A public drop-off site must be verified before public access is enabled.', 400, 'VALIDATION_ERROR');
    }
    if (finalPublicDropoff && finalApprovalStatus === 'approved' && finalVerificationStatus !== 'verified') {
      throw new AppError('A public drop-off site must be verified before approval.', 400, 'VALIDATION_ERROR');
    }
    if (finalPublicDropoff && (finalLatitude === null || finalLongitude === null || !finalMaterials.length)) {
      throw new AppError('A public drop-off site requires verified coordinates and accepted materials.', 400, 'VALIDATION_ERROR');
    }

    const nowIso = new Date().toISOString();
    const nextMaterials =
      data.acceptedMaterials !== undefined
        ? JSON.stringify(data.acceptedMaterials)
        : existing.accepted_materials;

    const changeType = existing.status === 'closed' && data.status === 'operational' ? 'reopened' : data.status === 'closed' && existing.status !== 'closed' ? 'temporarily_closed' : 'facility_updated';
    await withTransaction(db, async () => {
    await execute(db,
      `UPDATE facilities
       SET name = ?,
           type = ?,
           address = ?,
           latitude = ?,
           longitude = ?,
           accepted_materials = ?,
           opening_hours = ?,
           state = ?, district = ?, city = ?, region_zone = ?, facility_type = ?, public_dropoff = ?,
           verification_status = ?, source_url = ?, last_verified_at = ?, contact_info = ?, is_active = ?,
           approval_status = ?,
           status = ?, opening_days = ?, temporary_closure_reason = ?, expected_reopening_at = ?, capacity_kg = ?, capacity_available_kg = ?,
           updated_at = ?
       WHERE id = ?`
    , [
      data.name ?? existing.name,
      data.type ?? existing.type,
      data.address ?? existing.address,
      data.latitude ?? existing.latitude,
      data.longitude ?? existing.longitude,
      nextMaterials,
      data.openingHours ?? existing.opening_hours,
      data.state ?? existing.state, data.district ?? existing.district, data.city ?? existing.city,
      data.region_zone ?? existing.region_zone, data.facility_type ?? existing.facility_type,
      data.public_dropoff ?? existing.public_dropoff, data.verification_status ?? existing.verification_status,
      data.source_url ?? existing.source_url, data.last_verified_at ?? existing.last_verified_at,
      data.contact_info ?? existing.contact_info,
      data.is_active ?? existing.is_active,
      data.approval_status ?? existing.approval_status,
      data.status ?? existing.status,
      Object.hasOwn(data, 'opening_days') ? data.opening_days : existing.opening_days,
      Object.hasOwn(data, 'temporary_closure_reason') ? data.temporary_closure_reason : existing.temporary_closure_reason,
      Object.hasOwn(data, 'expected_reopening_at') ? data.expected_reopening_at : existing.expected_reopening_at,
      Object.hasOwn(data, 'capacity_kg') ? data.capacity_kg : existing.capacity_kg,
      Object.hasOwn(data, 'capacity_available_kg') ? data.capacity_available_kg : existing.capacity_available_kg,
      nowIso,
      facilityId
    ]);

    await execute(db,'INSERT INTO facility_change_history(facility_id,actor_id,change_type,details_json,created_at) VALUES(?,?,?,?,?)',[facilityId, req.user?.id ?? null, changeType, JSON.stringify(data), nowIso]);
    });

    const updated = await selectOne(db,'SELECT * FROM facilities WHERE id = ?',[facilityId]);
    res.status(200).json({
      message: 'Drop-off site updated.',
      facility: mapFacility(updated),
    });
  } catch (error) {
    next(error);
  }
};

export const deactivateFacility = async (req, res, next) => {
  try {
    const facilityId = parseFacilityId(req.params.id);
    const db = getDatabase();

    const existing = await selectOne(db,'SELECT * FROM facilities WHERE id = ?',[facilityId]);
    if (!existing) {
      throw new AppError('Drop-off site not found.', 404, 'NOT_FOUND');
    }

    const nowIso = new Date().toISOString();
    await withTransaction(db,async()=>{await execute(db,`UPDATE facilities SET status='closed',is_active=0,updated_at=? WHERE id=?`,[nowIso, facilityId]);await execute(db,'INSERT INTO facility_change_history(facility_id,actor_id,change_type,details_json,created_at) VALUES(?,?,?,?,?)',[facilityId, req.user?.id ?? null, 'deactivated', '{}', nowIso]);});

    const updated = await selectOne(db,'SELECT * FROM facilities WHERE id = ?',[facilityId]);
    res.status(200).json({
      message: 'Drop-off site deactivated.',
      facility: mapFacility(updated),
    });
  } catch (error) {
    next(error);
  }
};

export const recordFacilityReceipt = async (req, res, next) => {
  try {
    const reportId = Number.parseInt(req.params.reportId, 10);
    const facilityId = Number.parseInt(req.body?.facilityId, 10);
    const action = req.body?.action === 'reject' ? 'reject' : 'receive';
    const reason = String(req.body?.reason || '').trim();
    const db = getDatabase();
    if (!Number.isInteger(reportId) || reportId < 1 || !Number.isInteger(facilityId) || facilityId < 1) throw new AppError('A valid report and facility are required.', 400, 'VALIDATION_ERROR');
    if (action === 'reject' && reason.length < 5) throw new AppError('Provide a receipt rejection reason (at least 5 characters).', 400, 'VALIDATION_ERROR');
    const actualWeight = req.body?.actualWeightKg == null || req.body.actualWeightKg === '' ? null : Number(req.body.actualWeightKg);
    if (actualWeight !== null && (!Number.isFinite(actualWeight) || actualWeight < 0)) throw new AppError('Measured receipt weight must be non-negative.', 400, 'VALIDATION_ERROR');
    const report = await selectOne(db, `SELECT r.*, a.id assignment_id, a.verified_by_collector_at FROM waste_reports r LEFT JOIN report_assignments a ON a.report_id=r.id AND a.is_active=1 WHERE r.id=?`, [reportId]);
    const facility = await selectOne(db, 'SELECT * FROM facilities WHERE id=?', [facilityId]);
    if (!report || !facility) throw new AppError('Report or facility not found.', 404, 'NOT_FOUND');
    if (report.status !== 'collected') throw new AppError('Only collected waste can be confirmed as received.', 409, 'INVALID_TRANSITION');
    if (!report.assignment_id || !report.verified_by_collector_at) throw new AppError('A QR verified collection assignment is required before facility receipt.', 409, 'ASSIGNMENT_VERIFICATION_REQUIRED');
    if (action === 'receive') {
      if (!facility.is_active || facility.status !== 'operational') throw new AppError('Inactive or closed facilities cannot receive waste.', 409, 'FACILITY_UNAVAILABLE');
      if (!parseMaterials(facility.accepted_materials).includes(report.category)) throw new AppError('This facility does not accept the report waste category.', 409, 'CATEGORY_NOT_ACCEPTED');
    }
    const assignmentId = report.assignment_id;
    if (assignmentId && await selectOne(db, 'SELECT id FROM facility_receipts WHERE assignment_id=?', [assignmentId])) throw new AppError('Receipt was already recorded for this collection assignment.', 409, 'DUPLICATE_RECEIPT');
    const now = new Date().toISOString();
    const result = await withTransaction(db, async () => {
      const inserted=await execute(db, `INSERT INTO facility_receipts(report_id,assignment_id,facility_id,status,received_at,rejected_at,rejection_reason,received_by,actual_weight_kg,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)`,
        [reportId, assignmentId, facilityId, action === 'receive' ? 'received' : 'rejected', action === 'receive' ? now : null, action === 'reject' ? now : null, action === 'reject' ? reason : null, req.user?.id ?? null, action === 'receive' ? actualWeight : null, now]);
      const reward=action==='receive'?await createFacilityReceiptReward(db,{userId:report.citizen_id,assignmentId,reportId,category:report.category,actorId:req.user?.id,now}):null;
      return {id:Number(inserted.lastInsertRowid),reward};
    });
    res.status(201).json({ receipt: { id: result.id, reportId, assignmentId, facilityId, status: action === 'receive' ? 'received' : 'rejected', receivedAt: action === 'receive' ? now : null, rejectedAt: action === 'reject' ? now : null, rejectionReason: action === 'reject' ? reason : null }, reward: result.reward ? { eligible: result.reward.eligible, status: result.reward.status || (result.reward.eligible ? 'confirmed' : 'not_eligible'), points: result.reward.points || 0 } : null });
  } catch (error) { next(error); }
};

export const listFacilityProcessing = async (_req, res, next) => {
  try {
    const db = getDatabase();
    const rows = await selectAll(db,`SELECT pe.id,pe.receipt_id,pe.client_event_id,pe.actual_weight_kg,pe.processed_at,pe.processed_by,pe.note,
      fr.report_id,fr.facility_id,fr.status receipt_status,fr.actual_weight_kg received_weight_kg,f.name facility_name,
      r.category,r.district,r.is_demo report_is_demo,f.is_demo facility_is_demo
      FROM facility_processing_events pe JOIN facility_receipts fr ON fr.id=pe.receipt_id
      JOIN facilities f ON f.id=fr.facility_id JOIN waste_reports r ON r.id=fr.report_id
      ORDER BY pe.processed_at DESC,pe.id DESC LIMIT 500`);
    const pending = await selectAll(db,`SELECT fr.id receipt_id,fr.report_id,fr.facility_id,fr.actual_weight_kg received_weight_kg,fr.received_at,
      f.name facility_name,f.is_demo facility_is_demo,r.category,r.district,r.is_demo report_is_demo,
      COALESCE(SUM(pe.actual_weight_kg),0) processed_weight_kg
      FROM facility_receipts fr JOIN facilities f ON f.id=fr.facility_id JOIN waste_reports r ON r.id=fr.report_id
      LEFT JOIN facility_processing_events pe ON pe.receipt_id=fr.id
      WHERE fr.status='received' GROUP BY fr.id,fr.report_id,fr.facility_id,fr.actual_weight_kg,fr.received_at,f.name,f.is_demo,r.category,r.district,r.is_demo ORDER BY fr.received_at DESC,fr.id DESC LIMIT 500`);
    res.json({ events: rows, receipts: pending, timeZone: 'Asia/Kolkata' });
  } catch (error) { next(error); }
};

export const recordFacilityProcessing = async (req, res, next) => {
  try {
    const receiptId = Number.parseInt(req.params.receiptId, 10);
    const eventId = String(req.body?.clientEventId || '').trim();
    const weight = req.body?.actualWeightKg === '' || req.body?.actualWeightKg == null ? NaN : Number(req.body.actualWeightKg);
    const note = String(req.body?.note || '').trim().slice(0, 500);
    if (!Number.isInteger(receiptId) || receiptId < 1 || eventId.length < 8 || eventId.length > 120) throw new AppError('A valid receipt and processing event id are required.', 400, 'VALIDATION_ERROR');
    if (!Number.isFinite(weight) || weight <= 0 || weight > 1000000) throw new AppError('Enter a measured processed weight greater than zero.', 400, 'VALIDATION_ERROR');
    const db = getDatabase();
    const receipt = await selectOne(db,`SELECT fr.*,r.is_demo report_is_demo,f.is_demo facility_is_demo FROM facility_receipts fr
      JOIN waste_reports r ON r.id=fr.report_id JOIN facilities f ON f.id=fr.facility_id WHERE fr.id=?`,[receiptId]);
    if (!receipt || receipt.status !== 'received') throw new AppError('Only a confirmed facility receipt can be processed.', 409, 'INVALID_TRANSITION');
    const existing = await selectOne(db,'SELECT * FROM facility_processing_events WHERE receipt_id=? AND client_event_id=?',[receiptId, eventId]);
    if (existing) return res.status(200).json({ event: existing, duplicate: true });
    const result = await withTransaction(db, async () => {
      const lockClause = db.kind === 'postgres' ? ' FOR UPDATE' : '';
      await selectOne(db,`SELECT id FROM facility_receipts WHERE id=?${lockClause}`,[receiptId]);
      const prior = Number((await selectOne(db,'SELECT COALESCE(SUM(actual_weight_kg),0) total FROM facility_processing_events WHERE receipt_id=?',[receiptId])).total||0);
      if (receipt.actual_weight_kg !== null && prior + weight > receipt.actual_weight_kg + 0.0001) throw new AppError('Measured processing cannot exceed the measured received weight.', 409, 'PROCESSING_WEIGHT_EXCEEDED');
      const now = new Date().toISOString();
      const inserted = await execute(db,`INSERT INTO facility_processing_events(receipt_id,client_event_id,actual_weight_kg,processed_at,processed_by,note)
        VALUES(?,?,?,?,?,?)`,[receiptId, eventId, weight, now, req.user.id, note || null]);
      return { id: Number(inserted.lastInsertRowid), receiptId, actualWeightKg: weight, processedAt: now, processedBy: req.user.id, note: note || null };
    });
    res.status(201).json({ event: result });
  } catch (error) { next(error); }
};

export const getFacilityOperations = async (_req, res, next) => {
  try {
    const db = getDatabase();
    const summary = await selectOne(db,`SELECT SUM(CASE WHEN is_active=1 AND status='operational' THEN 1 ELSE 0 END) available,
      SUM(CASE WHEN status='closed' THEN 1 ELSE 0 END) closed,
      SUM(CASE WHEN is_active=1 AND capacity_kg IS NULL THEN 1 ELSE 0 END) unknown_capacity,
      SUM(CASE WHEN is_active=1 AND capacity_available_kg IS NULL THEN 1 ELSE 0 END) unknown_availability,
      SUM(CASE WHEN is_active=1 AND capacity_available_kg<=0 THEN 1 ELSE 0 END) limited_capacity FROM facilities`);
    const receipts = await selectAll(db,`SELECT fr.*, f.name facility_name FROM facility_receipts fr LEFT JOIN facilities f ON f.id=fr.facility_id ORDER BY fr.created_at DESC`);
    const pending = await selectAll(db,`SELECT r.id report_id,r.category,r.collected_at,a.id assignment_id FROM waste_reports r JOIN report_assignments a ON a.report_id=r.id AND a.is_active=1 WHERE r.status='collected' AND NOT EXISTS(SELECT 1 FROM facility_receipts fr WHERE fr.assignment_id=a.id)`);
    const quantities = await selectOne(db,`SELECT SUM(CASE WHEN fr.status='received' THEN fr.actual_weight_kg END) receivedKg,
      (SELECT SUM(pe.actual_weight_kg) FROM facility_processing_events pe JOIN facility_receipts pr ON pr.id=pe.receipt_id WHERE pr.status='received') processedKg
      FROM facility_receipts fr`);
    res.json({ summary, receipts, pendingReceipts: pending, quantities });
  } catch(error) { next(error); }
};

export const getFacilityChangeHistory = async (req, res, next) => {
  try {
    const facilityId = parseFacilityId(req.params.id);
    const db = getDatabase();
    const rows = await selectAll(db,`SELECT h.id,h.facility_id,h.change_type,h.details_json,h.created_at,u.id actor_id,u.full_name actor_name
      FROM facility_change_history h LEFT JOIN users u ON u.id=h.actor_id WHERE h.facility_id=? ORDER BY h.created_at DESC,h.id DESC`,[facilityId]);
    res.json({ changes: rows.map((row) => ({ id: row.id, facilityId: row.facility_id, type: row.change_type, details: JSON.parse(row.details_json || '{}'), actor: row.actor_id ? { id: row.actor_id, name: row.actor_name } : null, createdAt: row.created_at })) });
  } catch(error) { next(error); }
};
