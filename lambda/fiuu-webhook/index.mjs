import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import crypto from 'crypto';

const s3 = new S3Client({ region: 'ap-southeast-1' });
const BUCKET_NAME = 'member.cobnb.com.my';
const S3_PREFIX = 'pending-bookings';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json'
};

/**
 * Helper: Read JSON from S3
 */
async function getPendingBooking(orderid) {
  try {
    const key = `${S3_PREFIX}/${orderid}.json`;
    const res = await s3.send(new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key
    }));
    const raw = await res.Body.transformToString();
    return JSON.parse(raw);
  } catch (err) {
    if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) {
      return null;
    }
    console.error(`Error reading ${orderid} from S3:`, err);
    throw err;
  }
}

/**
 * Helper: Save JSON to S3
 */
async function savePendingBooking(orderid, data) {
  const key = `${S3_PREFIX}/${orderid}.json`;
  await s3.send(new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    Body: JSON.stringify(data, null, 2),
    ContentType: 'application/json'
  }));
}

/**
 * Helper: Acquire an atomic distributed lock for an order
 * Prevents duplicate bookings from simultaneous Webhook and Return requests.
 */
async function acquireBookingLock(orderid) {
  const pending = await getPendingBooking(orderid);
  if (!pending) return { acquired: false, pending: null, reason: 'NOT_FOUND' };

  // Already completed!
  if (pending.isConfirmed && pending.reservationNo) {
    return { acquired: false, pending, reason: 'ALREADY_CONFIRMED' };
  }

  // Check if another execution holds an active lock (< 45s old)
  const now = Date.now();
  if (pending.status === 'PROCESSING' && pending.lockedAt) {
    const lockAgeMs = now - new Date(pending.lockedAt).getTime();
    if (lockAgeMs < 45000) {
      console.log(`🔒 Order ${orderid} is currently locked by another process (lock age: ${lockAgeMs}ms). Skipping duplicate execution.`);
      return { acquired: false, pending, reason: 'LOCKED' };
    }
  }

  // Acquire lock
  pending.status = 'PROCESSING';
  pending.lockedAt = new Date().toISOString();
  await savePendingBooking(orderid, pending);
  return { acquired: true, pending };
}

async function releaseBookingLockOnError(orderid, pending, errorMessage = null) {
  try {
    if (pending) {
      pending.status = 'PENDING_PAYMENT';
      if (errorMessage) {
        pending.lastError = String(errorMessage).slice(0, 500);
        pending.lastErrorAt = new Date().toISOString();
      }
      delete pending.lockedAt;
      await savePendingBooking(orderid, pending);
    }
  } catch (err) {
    console.warn('Non-fatal: could not release lock:', err);
  }
}

/**
 * Helper: Ensure eZee BookingData conforms to multi-night comma-separated rate rules
 * and sanitize guest text fields to avoid InvalidData rejections.
 */
function normalizeEzeeBookingData(bookingData) {
  const cloned = JSON.parse(JSON.stringify(bookingData));
  let nights = 1;
  if (cloned.check_in_date && cloned.check_out_date) {
    const start = new Date(`${cloned.check_in_date}T00:00:00Z`);
    const end = new Date(`${cloned.check_out_date}T00:00:00Z`);
    const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
    if (Number.isFinite(diff) && diff >= 1) {
      nights = diff;
    }
  }

  const sanitizeText = (val, fallback = '') => {
    const cleaned = String(val ?? '')
      .replace(/&/g, ' and ')
      .replace(/[<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned || fallback;
  };

  if (cloned.Room_Details && typeof cloned.Room_Details === 'object') {
    for (const roomKey of Object.keys(cloned.Room_Details)) {
      const r = cloned.Room_Details[roomKey];
      if (!r || typeof r !== 'object') continue;

      r.First_Name = sanitizeText(r.First_Name, 'Guest');
      r.Last_Name = sanitizeText(r.Last_Name, 'User');
      if (r.SpecialRequest) r.SpecialRequest = sanitizeText(r.SpecialRequest, '');

      // Ensure baserate has exact `nights` comma-separated nightly values
      const baseParts = String(r.baserate ?? '0').split(',').map(s => s.trim()).filter(Boolean);
      if (nights > 1 && baseParts.length !== nights) {
        const totalCents = Math.round((parseFloat(baseParts[0]) || 0) * 100);
        const perNightCents = Math.floor(totalCents / nights);
        const remainder = totalCents - perNightCents * nights;
        r.baserate = Array.from({ length: nights }, (_, idx) => {
          const cents = idx === nights - 1 ? perNightCents + remainder : perNightCents;
          return (cents / 100).toFixed(2);
        }).join(',');
      } else if (nights === 1 && baseParts.length > 1) {
        r.baserate = (parseFloat(baseParts[0]) || 0).toFixed(2);
      }

      // Ensure extradultrate & extrachildrate match `nights`
      for (const extraField of ['extradultrate', 'extrachildrate']) {
        const parts = String(r[extraField] ?? '0').split(',').map(s => s.trim()).filter(Boolean);
        if (nights > 1 && parts.length !== nights) {
          r[extraField] = Array(nights).fill(parts[0] || '0').join(',');
        } else if (nights === 1) {
          r[extraField] = parts[0] || '0';
        }
      }
    }
  }

  return cloned;
}

/**
 * Helper: Call eZee API to Insert & Confirm Booking
 */
async function executeEzeeBooking(pendingData, fiuuPayment) {
  const hotelCode = pendingData.hotelCode;
  const apiKey = pendingData.apiKey;
  const rawBookingData = pendingData.bookingData;

  if (!hotelCode || !apiKey || !rawBookingData) {
    throw new Error(`Missing required eZee credentials in pending booking: hotelCode=${hotelCode}, apiKey=${Boolean(apiKey)}`);
  }

  const bookingData = normalizeEzeeBookingData(rawBookingData);

  // Update payment channel in bookingData if available from Fiuu
  if (fiuuPayment?.channel) {
    bookingData.Booking_Payment_Mode = fiuuPayment.channel;
  }

  console.log(`🚀 [eZee] Calling InsertBooking for Order: ${pendingData.orderid}, HotelCode: ${hotelCode}, Room_Details:`, JSON.stringify(bookingData.Room_Details));

  const insertParams = new URLSearchParams();
  insertParams.append('request_type', 'InsertBooking');
  insertParams.append('HotelCode', String(hotelCode).trim());
  insertParams.append('APIKey', String(apiKey).trim());
  insertParams.append('BookingData', JSON.stringify(bookingData));

  const insertUrl = `https://live.ipms247.com/booking/reservation_api/listing.php?request_type=InsertBooking&HotelCode=${encodeURIComponent(hotelCode)}&APIKey=${encodeURIComponent(apiKey)}`;

  const insertRes = await fetch(insertUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: insertParams.toString()
  });

  const insertText = await insertRes.text();
  console.log(`📥 [eZee] InsertBooking Raw Response:`, insertText);

  let parsedRes;
  try {
    parsedRes = JSON.parse(insertText);
  } catch (_) {
    parsedRes = insertText;
  }

  const resNumber = parsedRes?.ReservationNo ||
    (Array.isArray(parsedRes) && parsedRes[0]?.ReservationNo) ||
    parsedRes?.reservation_no ||
    parsedRes?.SubReservationNo?.[0] ||
    parsedRes?.Booking_No ||
    parsedRes?.id;

  if (!resNumber) {
    throw new Error(`eZee InsertBooking did not return a valid ReservationNo: ${insertText}`);
  }

  console.log(`✅ [eZee] Reservation Created: #${resNumber}. Now auto-confirming...`);

  // Confirm Booking in eZee
  let confirmSuccess = false;
  try {
    const inventoryMode = parsedRes?.Inventory_Mode || (Array.isArray(parsedRes) && parsedRes[0]?.Inventory_Mode) || 'REGULAR';
    const processData = {
      Action: 'ConfirmBooking',
      ReservationNo: String(resNumber),
      Inventory_Mode: String(inventoryMode),
      Error_Text: ''
    };

    const processUrl = `https://live.ipms247.com/booking/reservation_api/listing.php?request_type=ProcessBooking&HotelCode=${encodeURIComponent(hotelCode)}&APIKey=${encodeURIComponent(apiKey)}&Process_Data=${encodeURIComponent(JSON.stringify(processData))}`;

    const processRes = await fetch(processUrl);
    const processText = await processRes.text();
    console.log(`✅ [eZee] ProcessBooking Response:`, processText);
    confirmSuccess = true;
  } catch (procErr) {
    console.warn(`⚠️ [eZee] ProcessBooking non-fatal notice:`, procErr);
  }

  return {
    reservationNo: String(resNumber),
    isConfirmed: true,
    confirmSuccess,
    ezeeData: parsedRes
  };
}

/**
 * Main Lambda Handler
 */
export const handler = async (event) => {
  console.log('Incoming event:', {
    rawPath: event.rawPath || event.path,
    httpMethod: event.requestContext?.http?.method || event.httpMethod,
    headers: event.headers,
    queryStringParameters: event.queryStringParameters
  });

  const method = (event.requestContext?.http?.method || event.httpMethod || 'GET').toUpperCase();
  const path = event.rawPath || event.path || '';

  // Handle CORS Preflight
  if (method === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify({ message: 'OK' })
    };
  }

  // Parse Body (handle base64 and urlencoded/json)
  let bodyText = event.body || '';
  if (event.isBase64Encoded && bodyText) {
    bodyText = Buffer.from(bodyText, 'base64').toString('utf-8');
  }

  let bodyData = {};
  if (bodyText) {
    try {
      bodyData = JSON.parse(bodyText);
    } catch (_) {
      // Parse as URLSearchParams (standard form POST from Fiuu)
      const params = new URLSearchParams(bodyText);
      for (const [key, value] of params.entries()) {
        bodyData[key] = value;
      }
    }
  }

  const queryParams = event.queryStringParameters || {};

  // =========================================================================
  // ROUTE 1: GET /booking-status?orderid=COBNB-...
  // =========================================================================
  if (method === 'GET' && (path.includes('booking-status') || queryParams.orderid)) {
    const orderid = queryParams.orderid;
    if (!orderid) {
      return {
        statusCode: 400,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'Missing orderid parameter' })
      };
    }

    const booking = await getPendingBooking(orderid);
    if (!booking) {
      return {
        statusCode: 404,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'Booking not found', orderid })
      };
    }

    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        success: true,
        orderid: booking.orderid,
        isConfirmed: Boolean(booking.isConfirmed),
        reservationNo: booking.reservationNo || null,
        status: booking.status || (booking.isConfirmed ? 'CONFIRMED' : 'PENDING'),
        fiuuTranId: booking.fiuuTranId || null,
        confirmedAt: booking.confirmedAt || null,
        lastError: booking.lastError || null,
        hotelCode: booking.hotelCode,
        hotelName: booking.hotelName,
        bookingPayload: booking.bookingPayload,
        room: booking.room
      })
    };
  }

  // =========================================================================
  // ROUTE 2: POST /pending-booking (Save checkout payload before opening Fiuu)
  // =========================================================================
  if (method === 'POST' && (path.includes('pending-booking') || bodyData.action === 'save_pending')) {
    const { orderid } = bodyData;
    if (!orderid) {
      return {
        statusCode: 400,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'orderid is required' })
      };
    }

    const payloadToStore = {
      ...bodyData,
      isConfirmed: false,
      status: 'PENDING_PAYMENT',
      createdAt: new Date().toISOString()
    };

    await savePendingBooking(orderid, payloadToStore);
    console.log(`💾 Successfully stored pending booking for Order: ${orderid}`);

    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify({ success: true, orderid })
    };
  }

  // =========================================================================
  // ROUTE 3: Fiuu Return URL Handler (Browser redirect from Fiuu)
  // =========================================================================
  const isReturn = path.includes('return') || (method === 'POST' && bodyData.nbcb === '0');
  if (isReturn) {
    const orderid = bodyData.orderid || queryParams.orderid;
    const status = bodyData.status || queryParams.status;
    const tranID = bodyData.tranID || queryParams.tranID;
    const channel = bodyData.channel || queryParams.channel;
    const amount = bodyData.amount || queryParams.amount;

    console.log(`🔀 Fiuu Return Request (Browser Redirect) for Order: ${orderid}, Status: ${status}, TranID: ${tranID}`);

    // Build query string with all parameters for /payment-return
    const redirectParams = new URLSearchParams();
    const mergedData = { ...queryParams, ...bodyData };
    for (const [k, v] of Object.entries(mergedData)) {
      if (typeof v === 'string' || typeof v === 'number') {
        redirectParams.set(k, String(v));
      }
    }

    const redirectUrl = `https://member.cobnb.com.my/payment-return?${redirectParams.toString()}`;
    console.log(`↪️ Redirecting browser to: ${redirectUrl}`);

    return {
      statusCode: 303,
      headers: {
        'Location': redirectUrl,
        ...CORS_HEADERS
      },
      body: ''
    };
  }

  // =========================================================================
  // ROUTE 4: Fiuu Webhook / IPN Callback (POST /fiuu-webhook or general POST)
  // =========================================================================
  if (method === 'POST') {
    const orderid = bodyData.orderid || queryParams.orderid;
    const status = bodyData.status || queryParams.status;
    const tranID = bodyData.tranID || queryParams.tranID;
    const amount = bodyData.amount || queryParams.amount;
    const channel = bodyData.channel || queryParams.channel;
    const nbcb = bodyData.nbcb || queryParams.nbcb;

    console.log(`🔔 Fiuu IPN Webhook Received for Order: ${orderid}, Status: ${status}, TranID: ${tranID}, Channel: ${channel}, nbcb: ${nbcb}`);

    if (!orderid) {
      console.warn('⚠️ Webhook received without orderid');
      // Always return CB_OK so Fiuu doesn't retry bad requests
      return {
        statusCode: 200,
        headers: { 'Content-Type': 'text/plain' },
        body: 'CB_OK'
      };
    }

    // Status '00' = Payment Successful in Fiuu
    if (status === '00') {
      try {
        const lock = await acquireBookingLock(orderid);
        if (!lock.acquired) {
          if (lock.reason === 'ALREADY_CONFIRMED') {
            console.log(`ℹ️ Order ${orderid} is already confirmed with ReservationNo: ${lock.pending?.reservationNo}. Skipping duplicate.`);
          } else if (lock.reason === 'LOCKED') {
            console.log(`ℹ️ Order ${orderid} is currently locked and being processed by another thread. Skipping duplicate.`);
          } else {
            console.error(`❌ Pending booking not found in S3 for Order: ${orderid}`);
          }
          return {
            statusCode: 200,
            headers: { 'Content-Type': 'text/plain' },
            body: 'CB_OK'
          };
        }

        const pending = lock.pending;
        try {
          // Execute eZee PMS Booking Creation & Confirmation
          const result = await executeEzeeBooking(pending, { tranID, channel, amount });

          // Update S3 with Confirmed status
          pending.isConfirmed = true;
          pending.status = 'CONFIRMED';
          pending.reservationNo = result.reservationNo;
          pending.fiuuTranId = tranID;
          pending.fiuuPayment = bodyData;
          pending.channel = channel;
          pending.confirmedAt = new Date().toISOString();
          pending.ezeeData = result.ezeeData;
          delete pending.lockedAt;
          delete pending.lastError;
          delete pending.lastErrorAt;

          await savePendingBooking(orderid, pending);
          console.log(`🎉 Booking Confirmed and Updated in S3! Order: ${orderid}, Res#: ${result.reservationNo}`);
        } catch (execErr) {
          await releaseBookingLockOnError(orderid, pending, execErr?.message || String(execErr));
          throw execErr;
        }

      } catch (err) {
        console.error(`💥 Failed to execute eZee booking for Order ${orderid}:`, err);
      }
    } else {
      console.log(`ℹ️ Order ${orderid} payment status was not '00' (Received: ${status})`);
    }

    // Fiuu requires EXACTLY "CB_OK" response to confirm receipt of IPN
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'text/plain' },
      body: 'CB_OK'
    };
  }

  // Fallback for any other request
  return {
    statusCode: 200,
    headers: CORS_HEADERS,
    body: JSON.stringify({ message: 'COBNB Fiuu Webhook Service Active' })
  };
};

