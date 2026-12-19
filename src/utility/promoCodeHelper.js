/**
 * Promo Code validation & discount calculation helper for Zoho Creator
 * Promotion_Code_Online_Booking_Report.
 *
 * Supports all 5 promotion types:
 * 1. No. Of Nights / Percentage
 * 2. Percentage
 * 3. No. Of Nights / FLAT Rate
 * 4. No. Of Nights
 * 5. FLAT Rate
 */

export function getMalaysiaTodayYMD(dateObj = new Date()) {
  try {
    // en-CA formats reliably as YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kuala_Lumpur',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(dateObj);
  } catch (_) {
    return dateObj.toISOString().split('T')[0];
  }
}

export function validateAndCalculatePromo({
  match,
  code,
  nights,
  numRooms = 1,
  subtotal = 0,
  currencySign = 'RM',
  hotelName = '',
  buildingId = '',
  roomTypeMappingId = '',
  roomTypeNames = [],
  todayStr = getMalaysiaTodayYMD()
}) {
  if (!match) {
    return { valid: false, error: 'Invalid coupon code. Please verify and try again.' };
  }

  // 0. Active Status Validation
  const statusStr = String(match.Status ?? '').trim().toLowerCase();
  if (statusStr !== 'active') {
    return { valid: false, error: 'This promo code is currently inactive.' };
  }

  const normalizedCode = String(match.Promo_Code || code || '').trim();
  const parsedNights = Math.max(1, parseInt(nights, 10) || 1);
  const parsedRooms = Math.max(1, parseInt(numRooms, 10) || 1);
  const numericSubtotal = Math.max(0, parseFloat(subtotal) || 0);

  // 1. Expiration & Start Dates Check (From_Date, To_Date, DateExpired)
  const toDate = String(match.To_Date || '').trim();
  const dateExpired = String(match.DateExpired || '').trim();
  if (toDate && todayStr > toDate) {
    return { valid: false, error: `This promo code expired on ${toDate}.` };
  }
  if (dateExpired && todayStr > dateExpired) {
    return { valid: false, error: `This promo code expired on ${dateExpired}.` };
  }
  const expiry = toDate && dateExpired
    ? (toDate < dateExpired ? toDate : dateExpired)
    : (toDate || dateExpired);

  const fromDate = String(match.From_Date || '').trim();
  if (fromDate && todayStr < fromDate) {
    return { valid: false, error: `This promo code is only valid starting from ${fromDate}.` };
  }

  // 2. Minimum Required Nights & Maximum Allowed Nights Validation
  const rawMin = String(match.Minimum_Required_Qty ?? '').trim();
  const rawMax = String(match.Maximum_Allowed_Nights ?? '').trim();
  const minNights = rawMin !== '' ? parseInt(rawMin, 10) : 0;
  const maxNights = rawMax !== '' ? parseInt(rawMax, 10) : 0;

  if (Number.isFinite(minNights) && minNights > 0 && Number.isFinite(maxNights) && maxNights > 0) {
    if (maxNights < minNights) {
      return {
        valid: false,
        error: 'This promo code has an invalid stay-length configuration (maximum allowed nights is less than minimum required nights).'
      };
    }
    if (parsedNights < minNights || parsedNights > maxNights) {
      return {
        valid: false,
        error: minNights === maxNights
          ? `This promo code is only valid for a ${minNights}-night stay (current stay: ${parsedNights} night${parsedNights > 1 ? 's' : ''}).`
          : `This promo code is valid for stays of ${minNights} to ${maxNights} nights (current stay: ${parsedNights} night${parsedNights > 1 ? 's' : ''}).`
      };
    }
  } else {
    if (Number.isFinite(minNights) && minNights > 0 && parsedNights < minNights) {
      return {
        valid: false,
        error: `This promo code requires a minimum stay of ${minNights} night${minNights > 1 ? 's' : ''} (current stay: ${parsedNights} night${parsedNights > 1 ? 's' : ''}).`
      };
    }
    if (Number.isFinite(maxNights) && maxNights > 0 && parsedNights > maxNights) {
      return {
        valid: false,
        error: `This promo code is valid for a maximum stay of ${maxNights} night${maxNights > 1 ? 's' : ''} (current stay: ${parsedNights} night${parsedNights > 1 ? 's' : ''}).`
      };
    }
  }

  // 3. Property / Building Validation (by Zoho Building ID first, then exact Building_Name)
  const buildingList = Array.isArray(match.Building_Name)
    ? match.Building_Name
    : (match.Building_Name && typeof match.Building_Name === 'object' ? [match.Building_Name] : []);

  const normalizedBuildingId = String(buildingId || '').trim();
  const normalizedHotelName = String(hotelName || '').trim().toLowerCase();

  if (buildingList.length > 0 && (normalizedBuildingId || normalizedHotelName)) {
    const matchesBuilding = buildingList.some(b => {
      const bId = b && typeof b === 'object' ? String(b.ID || '').trim() : '';
      const bName = (b && typeof b === 'object' ? b.display_value : String(b || '')).trim();
      if (normalizedBuildingId && bId) {
        return bId === normalizedBuildingId;
      }
      return Boolean(bName && normalizedHotelName && bName.toLowerCase() === normalizedHotelName);
    });
    if (!matchesBuilding) {
      const validBuildings = buildingList
        .map(b => (b && typeof b === 'object' ? b.display_value : String(b || '')).trim())
        .filter(Boolean)
        .join(', ');
      return {
        valid: false,
        error: `This promo code is only valid for: ${validBuildings}.`
      };
    }
  }

  // 4. Room Type Mapping Validation (Ezee_Room_Type_Mapping)
  const roomMappingList = Array.isArray(match.Ezee_Room_Type_Mapping)
    ? match.Ezee_Room_Type_Mapping
    : (match.Ezee_Room_Type_Mapping && typeof match.Ezee_Room_Type_Mapping === 'object'
      ? [match.Ezee_Room_Type_Mapping]
      : []);

  const normalizedRoomMappingId = String(roomTypeMappingId || '').trim();
  const normalizedRoomNames = (Array.isArray(roomTypeNames) ? roomTypeNames : [])
    .map(n => String(n || '').trim().toLowerCase())
    .filter(Boolean);

  if (roomMappingList.length > 0 && (normalizedRoomMappingId || normalizedRoomNames.length > 0)) {
    const matchesRoom = roomMappingList.some(m => {
      const mId = m && typeof m === 'object' ? String(m.ID || '').trim() : '';
      const mName = (m && typeof m === 'object' ? m.display_value : String(m || '')).trim().toLowerCase();
      if (normalizedRoomMappingId && mId && mId === normalizedRoomMappingId) {
        return true;
      }
      return Boolean(mName && normalizedRoomNames.includes(mName));
    });
    if (!matchesRoom) {
      return {
        valid: false,
        error: 'This promo code is not valid for the selected room type.'
      };
    }
  }

  const oneTimeUsable = String(match.One_Time_Usable ?? '').trim().toLowerCase() === 'true' || match.One_Time_Usable === true;

  // 4. Discount Calculation across all 5 Promotion Types
  const rawType = String(match.Promotion_Type1 || '').trim();
  const typeLower = rawType.toLowerCase();

  let calculatedDiscount = 0;
  let badgeLabel = '';
  let typeLabel = '';
  let promoDesc = '';

  const isPercentType =
    typeLower === 'percentage' ||
    typeLower === 'no. of nights / percentage' ||
    typeLower.includes('percent');

  const isFlatType =
    typeLower === 'flat rate' ||
    typeLower === 'no. of nights / flat rate' ||
    typeLower.includes('flat');

  const isFreeNightsType =
    typeLower === 'no. of nights' ||
    (!isPercentType && !isFlatType && typeLower.includes('night'));

  if (isPercentType) {
    const pctVal = Math.max(0, Math.min(100, parseFloat(match.Percent_Discount || 0) || 0));
    typeLabel = typeLower.includes('night') ? 'Stay-Range Percentage Off' : 'Percentage Discount';
    calculatedDiscount = (numericSubtotal * pctVal) / 100;
    badgeLabel = `${pctVal}% Off Total`;
    promoDesc = `${pctVal}% discount applied across ${parsedRooms} room(s) for ${parsedNights} night(s).`;
  } else if (isFlatType) {
    const flatVal = Math.max(0, parseFloat(match.Flat_Rate_Discount || 0) || 0);
    typeLabel = typeLower.includes('night') ? 'Stay-Range Flat Rate Off' : 'Flat Rate Off';
    calculatedDiscount = Math.min(numericSubtotal, flatVal);
    badgeLabel = `Flat ${currencySign} ${flatVal.toFixed(2)} Off`;
    promoDesc = `Flat reduction of ${currencySign} ${flatVal.toFixed(2)} applied directly to your booking.`;
  } else if (isFreeNightsType) {
    const freeNights = Math.max(0, parseInt(match.Number_of_Free_Nights || 1, 10) || 0);
    typeLabel = 'Free Night Stay';
    const pricePerNight = numericSubtotal / parsedNights;
    const applicableFreeNights = Math.min(freeNights, parsedNights);
    calculatedDiscount = pricePerNight * applicableFreeNights;
    badgeLabel = `${applicableFreeNights} Night${applicableFreeNights > 1 ? 's' : ''} Free!`;
    promoDesc = `Get ${applicableFreeNights} complimentary night${applicableFreeNights > 1 ? 's' : ''} on your ${parsedNights}-night reservation.`;
  } else {
    typeLabel = 'Special Offer';
    calculatedDiscount = 0;
    badgeLabel = 'Offer Applied';
    promoDesc = match.Title || 'Special offer applied.';
  }

  return {
    valid: true,
    promoData: {
      code: normalizedCode,
      title: match.Title || badgeLabel,
      type: typeLabel,
      rawType,
      discountAmount: calculatedDiscount.toFixed(2),
      badgeLabel,
      description: promoDesc,
      expiryDate: expiry,
      fromDate,
      minNights: Number.isFinite(minNights) && minNights > 0 ? minNights : null,
      maxNights: Number.isFinite(maxNights) && maxNights > 0 ? maxNights : null,
      oneTimeUsable,
      fullPromo: match
    }
  };
}

/**
 * Check Zoho All_Promocode_Usage report to verify whether an email has already
 * availed a one-time usable promo code (case-insensitive email & code match).
 */
export async function checkPromoAlreadyAvailed({ zohoAxios, email, code }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!normalizedEmail || !normalizedCode) {
    return { alreadyAvailed: false };
  }

  const safeCode = normalizedCode.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const criteria = `(Promocode == "${safeCode}")`;
  const pageSize = 200;
  let from = 1;

  while (true) {
    try {
      const url = `/zoho-api/api/v2/brandontan18/housekeeping-system/report/All_Promocode_Usage?criteria=${encodeURIComponent(criteria)}&from=${from}&limit=${pageSize}`;
      const res = await zohoAxios.get(url);
      if (res?.data?.code === 3100) {
        return { alreadyAvailed: false };
      }
      const records = Array.isArray(res?.data?.data) ? res.data.data : [];
      const found = records.find(r =>
        String(r?.Email || '').trim().toLowerCase() === normalizedEmail &&
        String(r?.Promocode || '').trim().toUpperCase() === normalizedCode
      );
      if (found) {
        return { alreadyAvailed: true, record: found };
      }
      if (records.length < pageSize) {
        return { alreadyAvailed: false };
      }
      from += pageSize;
    } catch (err) {
      const status = err?.response?.status;
      const zohoCode = err?.response?.data?.code;
      // Zoho Creator returns HTTP 404 with code 3100 when no matching records exist
      if (status === 404 || zohoCode === 3100) {
        return { alreadyAvailed: false };
      }
      throw err;
    }
  }
}
