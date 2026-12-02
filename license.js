(function (global) {
  'use strict';

  // Live Gumroad Product ID on shipflow.gumroad.com/l/ledgermint-pro
  const GUMROAD_PRODUCT_ID = 'lsv_iIAM_zH-SqlR44A9AQ==';
  const STORAGE_KEY = 'ledgermint_pro_license';

  function getSavedLicense() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function isPro() {
    const lic = getSavedLicense();
    return Boolean(lic && lic.valid === true);
  }

  function clearLicense() {
    localStorage.removeItem(STORAGE_KEY);
  }

  async function verifyGumroadKey(licenseKey) {
    const key = String(licenseKey || '').trim();
    if (!key) {
      return { ok: false, message: 'Please enter a valid Gumroad license key.' };
    }

    const body = new URLSearchParams({
      product_id: GUMROAD_PRODUCT_ID,
      license_key: key,
      increment_uses_count: 'true',
    });

    try {
      const res = await fetch('https://api.gumroad.com/v2/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      const data = await res.json();
      if (data && data.success && !data.purchase?.refunded && !data.purchase?.chargebacked) {
        const record = {
          valid: true,
          key,
          email: data.purchase?.email || '',
          verifiedAt: new Date().toISOString(),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
        return { ok: true, message: 'Pro license activated! All exports and bulk merging are unlocked.' };
      }
      return { ok: false, message: data?.message || 'License key could not be verified or was refunded.' };
    } catch (err) {
      return { ok: false, message: 'Network error contacting Gumroad verification API.' };
    }
  }

  global.LedgerMintLicense = {
    GUMROAD_PRODUCT_ID,
    isPro,
    getSavedLicense,
    clearLicense,
    verifyGumroadKey,
  };
})(window);
