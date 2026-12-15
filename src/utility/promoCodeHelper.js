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
  todayStr = getMalaysiaTodayYMD()
}) {
  if (!match) {
    return { valid: false, error: 'Invalid coupon code. Please verify and try again.' };
  }

  const normalizedCode = String(match.Promo_Code || code || '').trim();
  const parsedNights = Math.max(1, parseInt(nights, 10) || 1);
  const parsedRooms = Math.max(1, parseInt(numRooms, 10) || 1);
  const numericSubtotal = Math.max(0, parseFloat(subtotal) || 0);

  // 1. Expiration & Start Dates Check (DateExpired, From_Date, To_Date)
  const expiry = String(match.DateExpired || match.To_Date || '').trim();
  if (expiry && todayStr > expiry) {
    return { valid: false, error: `This promo code expired on ${expiry}.` };
  }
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

  // 3. Property / Building Validation
  if (Array.isArray(match.Building_Name) && match.Building_Name.length > 0 && hotelName) {
    const matchesBuilding = match.Building_Name.some(b => {
      const bName = typeof b === 'object' ? b.display_value : String(b);
      return bName && (hotelName.toLowerCase().includes(bName.toLowerCase()) || bName.toLowerCase().includes(hotelName.toLowerCase()));
    });
    if (!matchesBuilding) {
      const validBuildings = match.Building_Name.map(b => (typeof b === 'object' ? b.display_value : b)).join(', ');
      return {
        valid: false,
        error: `This promo code is only valid for: ${validBuildings}.`
      };
    }
  }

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
      fullPromo: match
    }
  };
}
