import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import zohoAxios from '../../../utility/axiosInstance';
import { getData } from '../../../utility/LocalStorageService';
import {
  ArrowLeft,
  ArrowRight,
  Building,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Gift,
  Info,
  Mail,
  Phone,
  Sparkles,
  User,
  Users,
  X,
  AlertCircle
} from 'lucide-react';
import './Dashboards.css';

const STORAGE_KEY = 'cobnb_owner_free_stay_property';

const formatLocalYMD = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const parseLocalYMD = (ymd) => {
  if (!ymd || typeof ymd !== 'string') return null;
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
};

const addDaysYMD = (ymd, days) => {
  const d = parseLocalYMD(ymd);
  if (!d) return '';
  d.setDate(d.getDate() + days);
  return formatLocalYMD(d);
};

const getMonthStartYMD = (year, monthIndex) => {
  return formatLocalYMD(new Date(year, monthIndex, 1));
};

const getMonthEndYMD = (year, monthIndex) => {
  return formatLocalYMD(new Date(year, monthIndex + 1, 0));
};

const formatDisplayDate = (ymd) => {
  const d = parseLocalYMD(ymd);
  if (!d) return '';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const getDateRange = (start, end) => {
  const range = [];
  const curr = parseLocalYMD(start);
  const endDate = parseLocalYMD(end);
  if (!curr || !endDate) return range;

  while (curr <= endDate) {
    range.push(formatLocalYMD(curr));
    curr.setDate(curr.getDate() + 1);
  }
  return range;
};

const generateVoucherNo = () => {
  const min = 11111111;
  const max = 999999999;
  const randomNumber = Math.floor(Math.random() * (max - min + 1)) + min;
  return `APP-${randomNumber}`;
};

const GUEST_OPTIONS = [
  { label: '0', value: '00' },
  { label: '1', value: '01' },
  { label: '2', value: '02' },
  { label: '3', value: '03' },
  { label: '4', value: '04' }
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CalendarGrid = ({
  monthDate,
  onPrevMonth,
  onNextMonth,
  disabledMap,
  checkInDate,
  checkOutDate,
  onDayClick,
  readOnly = false,
  loading = false
}) => {
  const year = monthDate.getFullYear();
  const monthIndex = monthDate.getMonth();
  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const todayStr = formatLocalYMD(new Date());

  const monthTitle = monthDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  });

  const cells = [];
  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push({ empty: true, key: `empty-${i}` });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const ymd = formatLocalYMD(new Date(year, monthIndex, day));
    const isDisabled = Boolean(disabledMap[ymd]?.disabled);
    const isCheckIn = checkInDate === ymd && !isDisabled;
    const isCheckOut = checkOutDate === ymd && !isDisabled;
    const isInRange = Boolean(
      checkInDate &&
      checkOutDate &&
      ymd > checkInDate &&
      ymd < checkOutDate &&
      !isDisabled
    );
    const isToday = ymd === todayStr;
    cells.push({
      empty: false,
      key: ymd,
      day,
      ymd,
      isDisabled,
      isCheckIn,
      isCheckOut,
      isInRange,
      isToday
    });
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
        <button
          type="button"
          onClick={onPrevMonth}
          disabled={loading}
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '8px',
            border: '1px solid var(--color-border)',
            background: 'var(--color-bg-main)',
            color: 'var(--color-text-main)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: loading ? 'not-allowed' : 'pointer'
          }}
          aria-label="Previous month"
        >
          <ChevronLeft size={16} />
        </button>

        <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '16px', color: 'var(--color-text-main)' }}>
          {monthTitle}
        </div>

        <button
          type="button"
          onClick={onNextMonth}
          disabled={loading}
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '8px',
            border: '1px solid var(--color-border)',
            background: 'var(--color-bg-main)',
            color: 'var(--color-text-main)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: loading ? 'not-allowed' : 'pointer'
          }}
          aria-label="Next month"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '6px' }}>
        {WEEKDAYS.map(w => (
          <div key={w} style={{ textAlign: 'center', fontSize: '11px', fontWeight: 700, color: 'var(--color-text-muted)', padding: '4px 0' }}>
            {w}
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
        {cells.map(cell => {
          if (cell.empty) {
            return <div key={cell.key} style={{ height: '38px' }} />;
          }

          let bg = 'var(--color-bg-main)';
          let color = 'var(--color-text-main)';
          let border = cell.isToday ? '1px solid var(--color-accent)' : '1px solid var(--color-border)';
          let fontWeight = cell.isToday ? 700 : 500;

          if (cell.isDisabled) {
            bg = 'rgba(148, 163, 184, 0.16)';
            color = 'var(--color-text-muted)';
            border = '1px solid transparent';
          } else if (cell.isCheckIn) {
            bg = 'var(--color-primary)';
            color = 'var(--color-text-inverse)';
            border = '1px solid var(--color-primary)';
            fontWeight = 700;
          } else if (cell.isCheckOut) {
            bg = 'var(--color-accent)';
            color = '#111111';
            border = '1px solid var(--color-accent)';
            fontWeight = 700;
          } else if (cell.isInRange) {
            bg = 'rgba(197, 168, 128, 0.18)';
            border = '1px solid rgba(197, 168, 128, 0.45)';
            fontWeight = 600;
          }

          return (
            <button
              key={cell.key}
              type="button"
              disabled={readOnly || loading || cell.isDisabled}
              onClick={() => !readOnly && !loading && !cell.isDisabled && onDayClick(cell.ymd)}
              style={{
                height: '38px',
                borderRadius: '8px',
                background: bg,
                color,
                border,
                fontWeight,
                fontSize: '13px',
                cursor: (readOnly || loading || cell.isDisabled) ? 'not-allowed' : 'pointer',
                opacity: cell.isDisabled ? 0.45 : 1,
                textDecoration: cell.isDisabled ? 'line-through' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const OwnerFreeStay = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [routeData] = useState(() => {
    if (location.state?.item) {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(location.state.item));
      } catch (_) { }
      return location.state.item;
    }
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (_) { }
    return null;
  });

  const [disabledDates, setDisabledDates] = useState({});
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const [checkInDate, setCheckInDate] = useState('');
  const [checkOutDate, setCheckOutDate] = useState('');
  const [isCheckInMode, setIsCheckInMode] = useState(true);

  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [availabilityModalOpen, setAvailabilityModalOpen] = useState(false);

  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [adults, setAdults] = useState('0');
  const [children, setChildren] = useState('0');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast(prev => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  useEffect(() => {
    const loadOwnerDetails = async () => {
      try {
        const res = await getData('userDetails');
        if (res) {
          const data = JSON.parse(res);
          const displayName = data?.Guest_Name?.display_value
            || `${data?.first_name || ''} ${data?.last_name || ''}`.trim()
            || '';
          setName(displayName);
          setEmail(data?.member_email || '');
          setPhone(data?.Loyalty_member_phone_no || '');
          return;
        }
        const id = await getData('ID');
        if (id) {
          const memberRes = await zohoAxios.get(
            `/zoho-api/api/v2/brandontan18/housekeeping-system/report/loyalty_members_Report/${id}`
          );
          if (memberRes?.data?.code === 3000 && memberRes.data.data) {
            const data = memberRes.data.data;
            const displayName = data?.Guest_Name?.display_value
              || `${data?.first_name || ''} ${data?.last_name || ''}`.trim()
              || '';
            setName(displayName);
            setEmail(data?.member_email || '');
            setPhone(data?.Loyalty_member_phone_no || '');
          }
        }
      } catch (err) {
        console.error('Failed to load owner profile details:', err);
      }
    };
    loadOwnerDetails();
  }, []);

  const fetchCalendarData = useCallback(async (start, end) => {
    if (!routeData?.['Property_Name.Ezee_Hotel_ID'] || !routeData?.['Property_Name.Ezee_Key']) {
      return [];
    }
    const url = '/ezee-api/channelbookings/vacation_rental.php';
    const headers = {
      'Content-Type': 'application/json',
      AUTH_CODE: routeData['Property_Name.Ezee_Key']
    };
    const requestData = {
      request_type: 'get_calendar',
      body: {
        hotel_id: routeData['Property_Name.Ezee_Hotel_ID'],
        rooms: [
          {
            room_id: [routeData?.Ezee_RoomType_ID],
            room_code: [routeData?.Listing_Name],
            from_date: start,
            to_date: end
          }
        ]
      }
    };

    try {
      setCalendarLoading(true);
      const response = await axios.post(url, requestData, { headers });
      setCalendarLoading(false);

      const disdates = [];
      Object.values(response?.data?.data || {}).forEach(room => {
        if (!Array.isArray(room?.room_info)) return;

        room.room_info.forEach(info => {
          const resInfo = info?.reservation_info || {};

          // CASE 1 — Normal reservations (include check-in, exclude check-out)
          if (resInfo?.check_in && resInfo?.check_out) {
            const checkIn = resInfo.check_in.split(' ')[0];
            const checkOut = resInfo.check_out.split(' ')[0];
            const d = parseLocalYMD(checkIn);
            const endD = parseLocalYMD(checkOut);
            while (d && endD && d < endD) {
              disdates.push(formatLocalYMD(d));
              d.setDate(d.getDate() + 1);
            }
          }

          // CASE 2 — Block dates / Owner Stay (inclusive of fromdate and todate)
          const fromDateStr =
            resInfo?.fromdate ||
            resInfo?.from_date ||
            info?.fromdate ||
            info?.from_date;
          const toDateStr =
            resInfo?.todate ||
            resInfo?.to_date ||
            info?.todate ||
            info?.to_date;

          if (fromDateStr && toDateStr) {
            const from = parseLocalYMD(fromDateStr.split(' ')[0]);
            const to = parseLocalYMD(toDateStr.split(' ')[0]);
            while (from && to && from <= to) {
              disdates.push(formatLocalYMD(from));
              from.setDate(from.getDate() + 1);
            }
          }

          // CASE 3 — Single-date blocked entries
          if (
            info?.date &&
            (info?.available === 0 ||
              info?.available === '0' ||
              info?.avail === 0 ||
              info?.avail === '0' ||
              info?.status?.toLowerCase?.() === 'blocked' ||
              info?.is_blocked === true ||
              info?.is_blocked === 1)
          ) {
            disdates.push(info.date.split(' ')[0]);
          }
        });
      });

      return disdates;
    } catch (error) {
      setCalendarLoading(false);
      console.error('Fetch calendar error:', error?.response?.data || error?.message || error);
      return [];
    }
  }, [routeData]);

  const loadDisabledDatesForMonth = useCallback(async (start, end) => {
    const newDisabled = {};
    const remoteDisabled = await fetchCalendarData(start, end);

    // Mark past 365 days as disabled (before today)
    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    for (let i = 0; i < 365; i++) {
      const d = new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate() - i);
      newDisabled[formatLocalYMD(d)] = {
        disabled: true,
        color: '#d3d3d3',
        textColor: '#a9a9a9'
      };
    }

    remoteDisabled.forEach(dateStr => {
      if (dateStr) {
        newDisabled[dateStr] = {
          disabled: true,
          color: '#d3d3d3',
          textColor: '#a9a9a9'
        };
      }
    });

    setDisabledDates(prev => ({ ...prev, ...newDisabled }));
    return newDisabled;
  }, [fetchCalendarData]);

  useEffect(() => {
    if (!routeData) return;
    const now = new Date();
    const startOfMonth = getMonthStartYMD(now.getFullYear(), now.getMonth());
    const endOfMonth = getMonthEndYMD(now.getFullYear(), now.getMonth());
    loadDisabledDatesForMonth(startOfMonth, endOfMonth);
  }, [routeData, loadDisabledDatesForMonth]);

  const handleMonthStep = (delta) => {
    const next = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + delta, 1);
    setCalendarMonth(next);
    const start = getMonthStartYMD(next.getFullYear(), next.getMonth());
    const end = getMonthEndYMD(next.getFullYear(), next.getMonth());
    loadDisabledDatesForMonth(start, end);
  };

  const openDatePicker = (selectingCheckIn) => {
    setIsCheckInMode(selectingCheckIn);
    const anchorStr = selectingCheckIn ? checkInDate : checkOutDate;
    const anchorDate = parseLocalYMD(anchorStr) || new Date();
    const targetMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    setCalendarMonth(targetMonth);
    const start = getMonthStartYMD(targetMonth.getFullYear(), targetMonth.getMonth());
    const end = getMonthEndYMD(targetMonth.getFullYear(), targetMonth.getMonth());
    loadDisabledDatesForMonth(start, end);
    setDateModalOpen(true);
  };

  // const handleDayPress = (selectedDate) => {
  //   if (isCheckInMode) {
  //     setCheckInDate(selectedDate);
  //     const nextDay = addDaysYMD(selectedDate, 1);
  //     if (nextDay && !disabledDates[nextDay]?.disabled) {
  //       setCheckOutDate(nextDay);
  //     } else if (checkOutDate && checkOutDate <= selectedDate) {
  //       setCheckOutDate('');
  //     }
  //     setDateModalOpen(false);
  //   } else {
  //     if (!checkInDate || selectedDate <= checkInDate) {
  //       showToast('error', 'Check-Out date must be after Check-In date.');
  //       return;
  //     }
  //     const range = getDateRange(checkInDate, selectedDate);
  //     const invalidDates = range.filter(d => disabledDates[d]?.disabled);
  //     if (invalidDates.length > 0) {
  //       setDateModalOpen(false);
  //       showToast('error', 'Your selection includes unavailable or reserved dates. Please select a valid range.');
  //       return;
  //     }
  //     setCheckOutDate(selectedDate);
  //     setDateModalOpen(false);
  //   }
  // };


  const handleDayPress = (selectedDate) => {
    if (isCheckInMode) {
      // Set selected check-in date
      setCheckInDate(selectedDate);

      // Automatically select the next day as checkout
      const nextDay = addDaysYMD(selectedDate, 1);

      // Clear previous checkout before validating the new one
      setCheckOutDate('');
      if (nextDay) {
        // if (nextDay && !disabledDates[nextDay]?.disabled) {
        setCheckOutDate(nextDay);
      } else {
        showToast(
          'error',
          'The next day is unavailable. Please select another check-in date or choose checkout manually.'
        );
      }

      setDateModalOpen(false);
      return;
    }

    // Manual checkout selection
    if (!checkInDate || selectedDate <= checkInDate) {
      showToast(
        'error',
        'Check-Out date must be after Check-In date.'
      );
      return;
    }

    // Validate all dates between check-in and checkout
    const range = getDateRange(checkInDate, selectedDate);

    const invalidDates = range.filter(
      date => disabledDates[date]?.disabled
    );

    if (invalidDates.length > 0) {
      setDateModalOpen(false);
      showToast(
        'error',
        'Your selection includes unavailable or reserved dates. Please select a valid range.'
      );
      return;
    }

    setCheckOutDate(selectedDate);
    setDateModalOpen(false);
  };

  const resetCalendarToCurrentMonth = () => {
    const now = new Date();
    const cur = new Date(now.getFullYear(), now.getMonth(), 1);
    setCalendarMonth(cur);
    loadDisabledDatesForMonth(
      getMonthStartYMD(cur.getFullYear(), cur.getMonth()),
      getMonthEndYMD(cur.getFullYear(), cur.getMonth())
    );
  };

  const nightsCount = useMemo(() => {
    if (!checkInDate || !checkOutDate) return 0;
    return Math.max(0, getDateRange(checkInDate, checkOutDate).length - 1);
  }, [checkInDate, checkOutDate]);

  const handleSubmit = async () => {
    if (email === 'demo.cobnb@gmail.com') {
      showToast('error', 'You are not authorized for booking !');
      return;
    }
    if (!routeData?.['Property_Name.Ezee_Hotel_ID'] || !routeData?.['Property_Name.Ezee_Key']) {
      showToast('error', 'Property eZee configuration is incomplete.');
      return;
    }
    if (!checkInDate) {
      showToast('error', 'Select Check-In Date');
      return;
    }
    if (!checkOutDate) {
      showToast('error', 'Select Check-Out Date');
      return;
    }
    const parsedAdults = parseInt(adults, 10) || 0;
    const parsedChildren = parseInt(children, 10) || 0;
    if (parsedAdults === 0) {
      showToast('error', 'Select No. of Guest');
      return;
    }

    const nights = getDateRange(checkInDate, checkOutDate);
    const nightTotal = Math.max(1, nights.length - 1);
    const voucherNo = generateVoucherNo();

    const params = {
      data: {
        GuestName: name,
        Mobile: phone,
        Email: email,
        ArrivalDate: checkInDate,
        DepartureDate: checkOutDate,
        RoomNo: routeData?.Listing_Name,
        NoOfGuest: parsedAdults + parsedChildren,
        NoOfNights: nightTotal,
        Cleaning_Fee_PRS: routeData?.Cleaning_Cost,
        ReservationDate: formatLocalYMD(new Date()),
        Source: 'COBNB+',
        VoucherNo: voucherNo,
        Owners_Own_Stay: 'true'
      }
    };

    try {
      console.log("params", params)

      setSubmitting(true);
      const res = await zohoAxios.post(
        '/zoho-api/api/v2/brandontan18/housekeeping-system/form/New_Ezee_Bookings',
        params
      );
      setSubmitting(false);

      if (res?.data?.code === 3000) {
        navigate('/owner-free-stay-confirm', {
          state: {
            property: routeData,
            checkInDate,
            checkOutDate,
            nightsCount: nightTotal,
            adults: parsedAdults,
            children: parsedChildren,
            voucherNo,
            guestName: name,
            email,
            phone,
            cleaningCost: routeData?.Cleaning_Cost ?? '0'
          }
        });
      } else {
        showToast('error', res?.data?.message || 'Unable to submit free stay booking. Please try again.');
      }
    } catch (error) {
      setSubmitting(false);
      console.error('Owner free stay submission failed:', error?.response?.data || error?.message);
      showToast('error', error?.response?.data?.message || 'Submission failed. Please try again.');
    }
  };

  if (!routeData) {
    return (
      <div style={{ minHeight: '100vh', padding: '120px 24px', textAlign: 'center', background: 'var(--color-bg-main)' }}>
        <div style={{ maxWidth: '480px', margin: '0 auto', background: 'var(--color-bg-secondary)', padding: '36px', borderRadius: '16px', border: '1px solid var(--color-border)' }}>
          <AlertCircle size={48} color="var(--color-accent)" style={{ marginBottom: '16px' }} />
          <h2 style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text-main)', margin: '0 0 12px 0' }}>No Property Selected</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '14px', lineHeight: 1.6, margin: '0 0 24px 0' }}>
            Please select a property from your Owner Dashboard to book your complimentary free stay.
          </p>
          <button
            type="button"
            onClick={() => navigate('/welcome')}
            style={{ width: '100%', padding: '12px 24px', background: 'var(--color-accent)', color: '#111111', borderRadius: '8px', fontWeight: 700 }}
          >
            Back to Owner Dashboard
          </button>
        </div>
      </div>
    );
  }

  const propertyTitle = routeData?.Property_Name?.display_value || routeData?.['Property_Name.Building_Name'] || 'Managed Property';

  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-bg-main)', padding: '96px 20px 60px' }}>
      {/* Toast Notification */}
      {toast && (
        <div style={{
          position: 'fixed',
          top: '90px',
          right: '24px',
          zIndex: 1300,
          background: toast.type === 'error' ? '#ef4444' : '#10b981',
          color: '#ffffff',
          padding: '12px 18px',
          borderRadius: '10px',
          boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          maxWidth: '380px',
          fontSize: '13px',
          fontWeight: 600
        }}>
          <AlertCircle size={18} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} style={{ color: '#fff', display: 'flex' }}>
            <X size={16} />
          </button>
        </div>
      )}

      <div style={{ maxWidth: '880px', margin: '0 auto' }}>
        {/* Back Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <button
            type="button"
            onClick={() => navigate(-1)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid var(--color-border)',
              background: 'var(--color-bg-secondary)',
              color: 'var(--color-text-main)',
              fontSize: '13px',
              fontWeight: 600
            }}
          >
            <ArrowLeft size={16} /> Back to Properties
          </button>
          <span style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '1px', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>
            Owner Free Stay
          </span>
        </div>

        {/* Owner Privilege Banner */}
        <div style={{
          background: 'linear-gradient(135deg, #111827 0%, #1e293b 100%)',
          borderRadius: '16px',
          padding: '28px',
          marginBottom: '24px',
          color: '#ffffff',
          boxShadow: 'var(--shadow-md)',
          border: '1px solid rgba(197, 168, 128, 0.25)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{
            position: 'absolute',
            top: '-40px',
            right: '-40px',
            width: '180px',
            height: '180px',
            background: 'radial-gradient(circle, rgba(197, 168, 128, 0.22) 0%, transparent 70%)',
            pointerEvents: 'none'
          }} />

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '20px', position: 'relative', zIndex: 1 }}>
            <div style={{ flex: '1 1 380px' }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'rgba(197, 168, 128, 0.16)',
                border: '1px solid rgba(197, 168, 128, 0.45)',
                padding: '4px 12px',
                borderRadius: '999px',
                marginBottom: '12px'
              }}>
                <Sparkles size={12} color="#C5A880" />
                <span style={{ color: '#C5A880', fontSize: '10px', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}>
                  OWNER PRIVILEGE
                </span>
              </div>

              <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '28px', fontWeight: 700, margin: '0 0 8px 0', color: '#ffffff' }}>
                Book Your Free Stay
              </h1>
              <p style={{ margin: '0 0 16px 0', fontSize: '14px', color: 'rgba(255,255,255,0.78)', lineHeight: 1.5 }}>
                Select a managed property below to check availability and reserve dates.
              </p>

              <div style={{
                display: 'inline-flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '10px',
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.14)',
                borderRadius: '10px',
                padding: '10px 14px'
              }}>
                <Building size={16} color="#C5A880" />
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: '#ffffff' }}>
                    {routeData?.Listing_Name || propertyTitle}
                  </div>
                  <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.68)' }}>
                    {propertyTitle}
                  </div>
                </div>
                <span style={{
                  background: 'rgba(16, 185, 129, 0.2)',
                  color: '#34d399',
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: '999px',
                  letterSpacing: '0.6px'
                }}>
                  OWNER STAY
                </span>
                {nightsCount > 0 && (
                  <span style={{
                    background: '#C5A880',
                    color: '#111111',
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '3px 9px',
                    borderRadius: '999px'
                  }}>
                    {nightsCount} {nightsCount === 1 ? 'Night' : 'Nights'}
                  </span>
                )}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => {
                  resetCalendarToCurrentMonth();
                  setAvailabilityModalOpen(true);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: '#C5A880',
                  color: '#111111',
                  padding: '12px 18px',
                  borderRadius: '10px',
                  fontSize: '13px',
                  fontWeight: 700,
                  boxShadow: '0 4px 14px rgba(197, 168, 128, 0.3)',
                  cursor: 'pointer'
                }}
              >
                <CalendarIcon size={16} />
                {calendarLoading ? 'Loading Calendar...' : 'Availability Calendar'}
              </button>
            </div>
          </div>
        </div>

        {/* Form Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Stay Dates Card */}
          <div style={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: '14px', padding: '22px', boxShadow: 'var(--shadow-sm)' }}>
            <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '16px', fontWeight: 700, color: 'var(--color-text-main)', margin: '0 0 14px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CalendarIcon size={17} color="var(--color-accent)" /> Stay Dates
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '12px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => openDatePicker(true)}
                style={{
                  textAlign: 'left',
                  padding: '14px 16px',
                  borderRadius: '10px',
                  border: checkInDate ? '1px solid var(--color-accent)' : '1px solid var(--color-border)',
                  background: checkInDate ? 'rgba(197, 168, 128, 0.08)' : 'var(--color-bg-main)',
                  cursor: 'pointer'
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.8px', color: 'var(--color-text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>
                  CHECK-IN
                </div>
                <div style={{ fontSize: '15px', fontWeight: 700, color: checkInDate ? 'var(--color-text-main)' : 'var(--color-text-muted)' }}>
                  {checkInDate ? formatDisplayDate(checkInDate) : 'Select Date'}
                </div>
              </button>

              <ArrowRight size={18} color="var(--color-text-muted)" />

              <button
                type="button"
                onClick={() => openDatePicker(false)}
                style={{
                  textAlign: 'left',
                  padding: '14px 16px',
                  borderRadius: '10px',
                  border: checkOutDate ? '1px solid var(--color-accent)' : '1px solid var(--color-border)',
                  background: checkOutDate ? 'rgba(197, 168, 128, 0.08)' : 'var(--color-bg-main)',
                  cursor: 'pointer'
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.8px', color: 'var(--color-text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>
                  CHECK-OUT
                </div>
                <div style={{ fontSize: '15px', fontWeight: 700, color: checkOutDate ? 'var(--color-text-main)' : 'var(--color-text-muted)' }}>
                  {checkOutDate ? formatDisplayDate(checkOutDate) : 'Select Date'}
                </div>
              </button>
            </div>
          </div>

          {/* Owner Information Card */}
          <div style={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: '14px', padding: '22px', boxShadow: 'var(--shadow-sm)' }}>
            <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '16px', fontWeight: 700, color: 'var(--color-text-main)', margin: '0 0 14px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <User size={17} color="var(--color-accent)" /> Owner Information
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '6px' }}>
                  Full Name
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    value={name}
                    readOnly
                    placeholder="Name"
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-bg-main)',
                      color: 'var(--color-text-main)',
                      fontSize: '14px',
                      opacity: 0.85
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '6px' }}>
                  <Phone size={12} /> Phone
                </label>
                <input
                  type="text"
                  value={phone}
                  readOnly
                  placeholder="Phone No."
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-bg-main)',
                    color: 'var(--color-text-main)',
                    fontSize: '14px',
                    opacity: 0.85
                  }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '6px' }}>
                <Mail size={12} /> Email Address
              </label>
              <input
                type="email"
                value={email}
                readOnly
                placeholder="Email Address"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-bg-main)',
                  color: 'var(--color-text-main)',
                  fontSize: '14px',
                  opacity: 0.85
                }}
              />
            </div>
          </div>

          {/* Guests Card */}
          <div style={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: '14px', padding: '22px', boxShadow: 'var(--shadow-sm)' }}>
            <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '16px', fontWeight: 700, color: 'var(--color-text-main)', margin: '0 0 14px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={17} color="var(--color-accent)" /> Guests
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '6px' }}>
                  Adults
                </label>
                <select
                  value={adults}
                  onChange={(e) => setAdults(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-bg-main)',
                    color: 'var(--color-text-main)',
                    fontSize: '14px',
                    fontWeight: 600
                  }}
                >
                  <option value="0">Select Adults</option>
                  {GUEST_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '6px' }}>
                  Children
                </label>
                <select
                  value={children}
                  onChange={(e) => setChildren(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-bg-main)',
                    color: 'var(--color-text-main)',
                    fontSize: '14px',
                    fontWeight: 600
                  }}
                >
                  <option value="0">Select Children</option>
                  {GUEST_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Cleaning Fee Notice */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            background: 'rgba(245, 158, 11, 0.1)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            borderRadius: '10px',
            padding: '12px 16px',
            color: '#d97706',
            fontSize: '13px',
            fontWeight: 600
          }}>
            <Info size={16} />
            <span>* Cleaning fee applicable: RM {routeData?.Cleaning_Cost ?? '0'}</span>
          </div>

          {/* Confirm CTA */}
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            style={{
              width: '100%',
              padding: '15px 24px',
              borderRadius: '12px',
              background: 'var(--color-accent)',
              color: '#111111',
              fontSize: '15px',
              fontWeight: 800,
              letterSpacing: '0.5px',
              cursor: submitting ? 'not-allowed' : 'pointer',
              opacity: submitting ? 0.65 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: '0 6px 18px rgba(197, 168, 128, 0.3)'
            }}
          >
            <Gift size={18} />
            {submitting ? 'Processing...' : 'Confirm Owner Stay'}
          </button>
        </div>
      </div>

      {/* Interactive Date Selection Modal */}
      {dateModalOpen && (
        <div
          onClick={() => setDateModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 1200,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '420px',
              background: 'var(--color-bg-secondary)',
              borderRadius: '16px',
              border: '1px solid var(--color-border)',
              padding: '20px',
              boxShadow: '0 20px 45px rgba(0,0,0,0.3)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '17px', fontWeight: 700, color: 'var(--color-text-main)' }}>
                  {isCheckInMode ? 'Select Check-In Date' : 'Select Check-Out Date'}
                </h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  {routeData?.Listing_Name || 'Owner Free Stay'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDateModalOpen(false)}
                style={{ width: '30px', height: '30px', borderRadius: '50%', background: 'var(--color-bg-main)', border: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-main)' }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '14px', padding: '8px 10px', borderRadius: '8px', background: 'var(--color-bg-main)', border: '1px solid var(--color-border)', marginBottom: '12px', fontSize: '11px', color: 'var(--color-text-muted)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: 'var(--color-accent)' }} /> Selected
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#94a3b8' }} /> Unavailable / Blocked
              </span>
            </div>

            <CalendarGrid
              monthDate={calendarMonth}
              onPrevMonth={() => handleMonthStep(-1)}
              onNextMonth={() => handleMonthStep(1)}
              disabledMap={disabledDates}
              checkInDate={checkInDate}
              checkOutDate={checkOutDate}
              onDayClick={handleDayPress}
              loading={calendarLoading}
            />

            {calendarLoading && (
              <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '10px' }}>
                Checking live room availability...
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                resetCalendarToCurrentMonth();
                setDateModalOpen(false);
              }}
              style={{
                width: '100%',
                marginTop: '14px',
                padding: '10px',
                borderRadius: '8px',
                background: 'var(--color-primary)',
                color: 'var(--color-text-inverse)',
                fontWeight: 700,
                fontSize: '13px'
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Read-Only Availability Preview Modal */}
      {availabilityModalOpen && (
        <div
          onClick={() => setAvailabilityModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 1200,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '420px',
              background: 'var(--color-bg-secondary)',
              borderRadius: '16px',
              border: '1px solid var(--color-border)',
              padding: '20px',
              boxShadow: '0 20px 45px rgba(0,0,0,0.3)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '17px', fontWeight: 700, color: 'var(--color-text-main)' }}>
                  Room Availability
                </h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  {routeData?.Listing_Name || 'Owner Free Stay'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAvailabilityModalOpen(false)}
                style={{ width: '30px', height: '30px', borderRadius: '50%', background: 'var(--color-bg-main)', border: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-main)' }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '14px', padding: '8px 10px', borderRadius: '8px', background: 'var(--color-bg-main)', border: '1px solid var(--color-border)', marginBottom: '12px', fontSize: '11px', color: 'var(--color-text-muted)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#94a3b8' }} /> Booked / Blocked
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '9px', height: '9px', borderRadius: '50%', border: '1px solid var(--color-border)', background: 'var(--color-bg-main)' }} /> Available
              </span>
            </div>

            <CalendarGrid
              monthDate={calendarMonth}
              onPrevMonth={() => handleMonthStep(-1)}
              onNextMonth={() => handleMonthStep(1)}
              disabledMap={disabledDates}
              checkInDate={checkInDate}
              checkOutDate={checkOutDate}
              onDayClick={() => { }}
              readOnly={true}
              loading={calendarLoading}
            />

            {calendarLoading && (
              <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '10px' }}>
                Refreshing availability...
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                resetCalendarToCurrentMonth();
                setAvailabilityModalOpen(false);
              }}
              style={{
                width: '100%',
                marginTop: '14px',
                padding: '10px',
                borderRadius: '8px',
                background: 'var(--color-primary)',
                color: 'var(--color-text-inverse)',
                fontWeight: 700,
                fontSize: '13px'
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default OwnerFreeStay;
