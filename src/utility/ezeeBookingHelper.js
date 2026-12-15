/**
 * Helpers for constructing valid eZee PMS InsertBooking payloads.
 * eZee requires multi-night reservations (nights > 1) to pass comma-separated
 * per-night rate values for baserate, extradultrate, and extrachildrate.
 */

export function calculateNightCount(checkInDate, checkOutDate, fallbackNights = 1) {
  if (checkInDate && checkOutDate && checkInDate !== 'YYYY-MM-DD' && checkOutDate !== 'YYYY-MM-DD') {
    const start = new Date(`${checkInDate}T00:00:00Z`);
    const end = new Date(`${checkOutDate}T00:00:00Z`);
    const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
    if (Number.isFinite(diff) && diff >= 1) {
      return diff;
    }
  }
  const parsed = parseInt(fallbackNights || 1, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export function sanitizeEzeeText(val, fallback = '') {
  const cleaned = String(val ?? '')
    .replace(/&/g, ' and ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

export function formatNightlyBaseRates(perRoomTotal, nights, dailyRates = null, discountPerRoom = 0) {
  const safeNights = Math.max(1, parseInt(nights || 1, 10) || 1);
  const safeDiscount = Math.max(0, parseFloat(discountPerRoom) || 0);

  if (safeNights > 1 && Array.isArray(dailyRates) && dailyRates.length === safeNights) {
    const nightCents = dailyRates.map(d => Math.round((parseFloat(d?.rate ?? d?.baseRateStr ?? 0) || 0) * 100));
    if (nightCents.every(c => c >= 0)) {
      if (safeDiscount > 0) {
        const totalCents = nightCents.reduce((s, c) => s + c, 0);
        const discountCents = Math.min(totalCents, Math.round(safeDiscount * 100));
        if (totalCents > 0) {
          let remainingDiscount = discountCents;
          const discounted = nightCents.map((c, idx) => {
            const share = idx === nightCents.length - 1
              ? remainingDiscount
              : Math.min(c, Math.round((c / totalCents) * discountCents));
            remainingDiscount -= share;
            return (Math.max(0, c - share) / 100).toFixed(2);
          });
          return discounted.join(',');
        }
      }
      return nightCents.map(c => (c / 100).toFixed(2)).join(',');
    }
  }

  const grossCents = Math.round((parseFloat(perRoomTotal) || 0) * 100);
  const discountCents = Math.round(safeDiscount * 100);
  const totalCents = Math.max(0, grossCents - discountCents);

  if (safeNights === 1) {
    return (totalCents / 100).toFixed(2);
  }

  const baseCents = Math.floor(totalCents / safeNights);
  const remainder = totalCents - baseCents * safeNights;
  return Array.from({ length: safeNights }, (_, idx) => {
    const cents = idx === safeNights - 1 ? baseCents + remainder : baseCents;
    return (cents / 100).toFixed(2);
  }).join(',');
}

export function formatNightlyExtraRate(rawRate, nights) {
  const safeNights = Math.max(1, parseInt(nights || 1, 10) || 1);
  const str = String(rawRate ?? '0').trim() || '0';
  const parts = str.split(',').map(p => p.trim()).filter(Boolean);

  if (safeNights === 1) {
    return parts[0] || '0';
  }
  if (parts.length === safeNights) {
    return parts.join(',');
  }
  const single = parts[0] || '0';
  return Array(safeNights).fill(single).join(',');
}

export function buildEzeeRoomDetails({
  numRooms,
  nights,
  room,
  bookingPayload,
  roomTypeId,
  rateTypeId,
  roomRateId
}) {
  const numRoomsInt = Math.max(1, parseInt(numRooms || 1, 10) || 1);
  const safeNights = Math.max(1, parseInt(nights || 1, 10) || 1);

  const singleRoomTotalRaw = room?.room_rates_info?.totalprice_inclusive_all
    || room?.room_rates_info?.rack_rate
    || room?.price;

  const perRoomTotal = singleRoomTotalRaw !== undefined && singleRoomTotalRaw !== null && singleRoomTotalRaw !== ''
    ? parseFloat(singleRoomTotalRaw)
    : (parseFloat(bookingPayload?.subtotalAmount || bookingPayload?.totalAmount || 0) / numRoomsInt);

  const totalDiscount = Math.max(0, parseFloat(bookingPayload?.discountAmount || 0) || 0);
  const discountPerRoom = totalDiscount / numRoomsInt;

  const dailyRates = room?.dailyRates || room?.room_rates_info?.daily_rates || null;
  const baserateStr = formatNightlyBaseRates(perRoomTotal, safeNights, dailyRates, discountPerRoom);
  const extraAdultStr = formatNightlyExtraRate(room?.room_rates_info?.extradultrate || '0', safeNights);
  const extraChildStr = formatNightlyExtraRate(room?.room_rates_info?.extrachildrate || '0', safeNights);

  const roomDetails = {};
  for (let i = 1; i <= numRoomsInt; i++) {
    const roomKey = `Room_${i}`;
    const rObj = {
      Rateplan_Id: String(roomRateId || roomTypeId || ''),
      Ratetype_Id: String(rateTypeId || roomTypeId || ''),
      Roomtype_Id: String(roomTypeId || ''),
      baserate: baserateStr,
      extradultrate: extraAdultStr,
      extrachildrate: extraChildStr,
      number_adults: String(bookingPayload?.numAdults || 1),
      number_children: String(bookingPayload?.numChildren || 0),
      ExtraChild_Age: parseInt(bookingPayload?.numChildren || 0, 10) > 0 ? String(bookingPayload?.extraChildAge || '5') : '',
      Title: String(bookingPayload?.guest?.title || 'Mr.'),
      First_Name: sanitizeEzeeText(bookingPayload?.guest?.firstName, 'Guest'),
      Last_Name: sanitizeEzeeText(bookingPayload?.guest?.lastName, 'User'),
      Gender: '',
      SpecialRequest: ''
    };

    if (bookingPayload?.appliedPromo?.id && bookingPayload?.appliedPromo?.code) {
      rObj.Promotion_Details = {
        Promotional_Code: String(bookingPayload.appliedPromo.code),
        Promotion_Id: String(bookingPayload.appliedPromo.id),
        Promotion_Name: sanitizeEzeeText(bookingPayload.appliedPromo.name || bookingPayload.appliedPromo.code),
        Promotion_Description: sanitizeEzeeText(bookingPayload.appliedPromo.type || '')
      };
    }

    roomDetails[roomKey] = rObj;
  }

  return roomDetails;
}
