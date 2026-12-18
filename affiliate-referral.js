(() => {
  const storageKey = 'hlxAffiliateCode';
  const code = (new URLSearchParams(location.search).get('ref') || '').trim().toUpperCase();
  const discountInput = document.querySelector('#discountCode');
  try {
    if (/^[A-Z0-9_-]{1,40}$/.test(code)) sessionStorage.setItem(storageKey, code);
    if (!discountInput || discountInput.value) return;
    const referral = sessionStorage.getItem(storageKey);
    if (referral && /^[A-Z0-9_-]{1,40}$/.test(referral)) {
      discountInput.value = referral;
      document.querySelector('#applyDiscount').click();
    }
  } catch {
    // Customers can enter the code manually if browser storage is unavailable.
  }
})();
