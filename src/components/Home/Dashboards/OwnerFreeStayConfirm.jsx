import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Gift, Home, Info, Users } from 'lucide-react';

const OwnerFreeStayConfirm = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state || {};

  const {
    property,
    checkInDate,
    checkOutDate,
    nightsCount,
    adults,
    children,
    voucherNo,
    guestName,
    cleaningCost
  } = state;

  const listingName = property?.Listing_Name || property?.Property_Name?.display_value || 'Owner Stay Property';

  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-bg-main)', padding: '96px 20px 60px' }}>
      <div style={{ maxWidth: '580px', margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <button
            type="button"
            onClick={() => navigate('/welcome', { replace: true })}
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
            <ArrowLeft size={16} /> Back
          </button>
          <span style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '1px', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>
            Booking Status
          </span>
        </div>

        <div style={{
          background: 'var(--color-bg-secondary)',
          borderRadius: '18px',
          border: '1px solid var(--color-border)',
          padding: '32px 26px',
          textAlign: 'center',
          boxShadow: 'var(--shadow-md)'
        }}>
          <div style={{
            width: '84px',
            height: '84px',
            borderRadius: '50%',
            background: 'rgba(16, 185, 129, 0.14)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 18px',
            boxShadow: '0 10px 25px rgba(16, 185, 129, 0.2)'
          }}>
            <CheckCircle2 size={46} color="#10b981" />
          </div>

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
            <Gift size={12} color="var(--color-accent)" />
            <span style={{ color: 'var(--color-accent)', fontSize: '10px', fontWeight: 700, letterSpacing: '0.8px' }}>
              OWNER FREE STAY
            </span>
          </div>

          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '26px', fontWeight: 700, color: 'var(--color-text-main)', margin: '0 0 8px 0' }}>
            Booking Confirmed!
          </h1>
          <p style={{ fontSize: '14px', color: 'var(--color-text-muted)', lineHeight: 1.6, margin: '0 0 22px 0' }}>
            Your owner stay has been successfully submitted. You will receive a confirmation shortly.
          </p>

          {(voucherNo || checkInDate) && (
            <div style={{
              textAlign: 'left',
              background: 'var(--color-bg-main)',
              borderRadius: '12px',
              border: '1px solid var(--color-border)',
              padding: '16px',
              marginBottom: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              fontSize: '13px'
            }}>
              {voucherNo && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Voucher No</span>
                  <strong style={{ color: 'var(--color-accent)' }}>{voucherNo}</strong>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Property</span>
                <strong style={{ color: 'var(--color-text-main)' }}>{listingName}</strong>
              </div>
              {guestName && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Owner</span>
                  <span style={{ color: 'var(--color-text-main)', fontWeight: 600 }}>{guestName}</span>
                </div>
              )}
              {checkInDate && checkOutDate && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--color-text-muted)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Calendar size={13} /> Stay Dates
                  </span>
                  <span style={{ color: 'var(--color-text-main)', fontWeight: 600 }}>
                    {checkInDate} → {checkOutDate} ({nightsCount || 1} night{(nightsCount || 1) > 1 ? 's' : ''})
                  </span>
                </div>
              )}
              {adults !== undefined && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--color-text-muted)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Users size={13} /> Guests
                  </span>
                  <span style={{ color: 'var(--color-text-main)', fontWeight: 600 }}>
                    {adults} Adult{adults !== 1 ? 's' : ''}{children ? `, ${children} Child${children !== 1 ? 'ren' : ''}` : ''}
                  </span>
                </div>
              )}
              {cleaningCost !== undefined && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Cleaning Fee</span>
                  <span style={{ color: '#d97706', fontWeight: 700 }}>RM {cleaningCost}</span>
                </div>
              )}
            </div>
          )}

          <div style={{
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            borderRadius: '10px',
            padding: '12px 14px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            fontSize: '12px',
            color: 'var(--color-text-main)',
            lineHeight: 1.5
          }}>
            <Info size={16} color="#10b981" style={{ flexShrink: 0 }} />
            <span>Check your email or notifications for your stay voucher and check-in details.</span>
          </div>

          <button
            type="button"
            onClick={() => navigate('/welcome', { replace: true })}
            style={{
              width: '100%',
              padding: '13px 20px',
              borderRadius: '10px',
              background: 'var(--color-primary)',
              color: 'var(--color-text-inverse)',
              fontSize: '14px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: 'pointer'
            }}
          >
            <Home size={16} /> Back to Home
          </button>
        </div>
      </div>
    </div>
  );
};

export default OwnerFreeStayConfirm;
