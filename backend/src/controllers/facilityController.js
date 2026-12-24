import { getDatabase } from '../db/index.js';
import { AppError } from '../middleware/errorHandler.js';
import { ALLOWED_CATEGORIES } from './reportController.js';
import { findTNPCBZone } from '../utils/tnRegions.js';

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

export const listPublicFacilities = (req, res, next) => {
  try {
    const db = getDatabase();
    const { search = '', material = '', district = '', regionZone = '', latitude, longitude, radius } = req.query;
    const includeDemo = ['true', '1'].includes(String(req.query.demo || '').toLowerCase());

    const publicCondition = `status = 'operational' AND is_active = 1 AND approval_status = 'approved'
      AND public_dropoff = 1 AND verification_status = 'verified'
      AND latitude IS NOT NULL AND longitude IS NOT NULL`;
    const rows = includeDemo
      ? db.prepare(`SELECT * FROM facilities WHERE (${publicCondition}) OR
          (is_demo = 1 AND state = 'Tamil Nadu' AND status = 'operational' AND is_active = 1 AND approval_status = 'approved'
           AND latitude IS NOT NULL AND longitude IS NOT NULL)
          ORDER BY CASE WHEN is_demo = 1 AND district = 'Karur' THEN 0
                        WHEN is_demo = 1 AND district = 'Tiruchirappalli' THEN 1
                        WHEN is_demo = 1 AND district = 'Erode' THEN 2
                        WHEN is_demo = 1 AND district = 'Namakkal' THEN 3
                        WHEN is_demo = 1 AND district = 'Salem' THEN 4
                        ELSE 5 END, name ASC`).all()
      : db.prepare(`SELECT * FROM facilities WHERE ${publicCondition} ORDER BY name ASC`).all();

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

    let directoryListings = db.prepare("SELECT * FROM facilities WHERE is_active = 1 AND status = 'operational' AND approval_status = 'approved' AND verification_status = 'directory_listed'").all().map(mapFacility);
    if (district) directoryListings = directoryListings.filter((site) => site.district.toLowerCase() === String(district).toLowerCase());
    if (regionZone) directoryListings = directoryListings.filter((site) => site.regionZone.toLowerCase() === String(regionZone).toLowerCase());
    if (material && material !== 'all') directoryListings = directoryListings.filter((site) => site.acceptedMaterials.includes(material));
    if (queryText) directoryListings = directoryListings.filter((site) => `${site.name} ${site.address} ${site.district}`.toLowerCase().includes(queryText));
    res.status(200).json({ facilities: sites, directoryListings });
  } catch (error) {
    next(error);
  }
};

export const listAdminFacilities = (_req, res, next) => {
  try {
    const db = getDatabase();
    const rows = db
      .prepare(
        `SELECT *
         FROM facilities
         ORDER BY id DESC`
      )
      .all();

    res.status(200).json({ facilities: rows.map(mapFacility) });
  } catch (error) {
    next(error);
  }
};

export const createFacility = (req, res, next) => {
  try {
    const data = validateFacilityPayload(req.body || {}, { partial: false });
    if (data.public_dropoff && data.approval_status === 'approved' && data.verification_status !== 'verified') {
      throw new AppError('A public drop-off site must be verified before approval.', 400, 'VALIDATION_ERROR');
    }
    const db = getDatabase();
    const nowIso = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO facilities (
          name, type, address, latitude, longitude,
          accepted_materials, opening_hours, status, is_demo,
          state,district,city,region_zone,facility_type,public_dropoff,verification_status,source_url,last_verified_at,contact_info,is_active,
          approval_status,created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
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
        nowIso,
        nowIso
      );

    const created = db.prepare('SELECT * FROM facilities WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({
      message: 'Drop-off site created.',
      facility: mapFacility(created),
    });
  } catch (error) {
    next(error);
  }
};

export const updateFacility = (req, res, next) => {
  try {
    const facilityId = parseFacilityId(req.params.id);
    const data = validateFacilityPayload(req.body || {}, { partial: true });
    const db = getDatabase();

    const existing = db.prepare('SELECT * FROM facilities WHERE id = ?').get(facilityId);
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

    db.prepare(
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
           status = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(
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
      nowIso,
      facilityId
    );

    const updated = db.prepare('SELECT * FROM facilities WHERE id = ?').get(facilityId);
    res.status(200).json({
      message: 'Drop-off site updated.',
      facility: mapFacility(updated),
    });
  } catch (error) {
    next(error);
  }
};

export const deactivateFacility = (req, res, next) => {
  try {
    const facilityId = parseFacilityId(req.params.id);
    const db = getDatabase();

    const existing = db.prepare('SELECT * FROM facilities WHERE id = ?').get(facilityId);
    if (!existing) {
      throw new AppError('Drop-off site not found.', 404, 'NOT_FOUND');
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE facilities SET status = 'closed', is_active = 0, updated_at = ? WHERE id = ?`
    ).run(nowIso, facilityId);

    const updated = db.prepare('SELECT * FROM facilities WHERE id = ?').get(facilityId);
    res.status(200).json({
      message: 'Drop-off site deactivated.',
      facility: mapFacility(updated),
    });
  } catch (error) {
    next(error);
  }
};
