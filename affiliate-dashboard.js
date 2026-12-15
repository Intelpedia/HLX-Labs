(() => {
  const status = document.querySelector('#affiliateStatus');
  const review = document.querySelector('#affiliateReview');
  const signIn = document.querySelector('#affiliateSignIn');
  const metrics = document.querySelector('#affiliateMetrics');
  const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  let requestVersion = 0;

  async function loadReview() {
    const version = ++requestVersion;
    review.hidden = true;
    metrics.replaceChildren();
    signIn.hidden = true;
    try {
      const { data, error } = await hlxSupabase.auth.getSession();
      if (version !== requestVersion) return;
      if (error || !data.session) {
        signIn.hidden = false;
        status.textContent = 'Sign in with your approved affiliate account.';
        return;
      }
      const response = await fetch(HLX_SUPABASE_URL + '/functions/v1/discount-report?view=affiliate', {
        headers: { Authorization: 'Bearer ' + data.session.access_token }, cache: 'no-store'
      });
      const result = await response.json();
      if (version !== requestVersion) return;
      if (!response.ok) {
        signIn.hidden = response.status !== 401;
        status.textContent = result.error || 'Affiliate review is unavailable.';
        return;
      }
      for (const [label, value] of [
        ['Your code', result.code],
        ['Paid orders', result.paid_orders],
        ['Product sales', currency.format(result.product_sales_cents / 100)],
        ['Commission rate', result.commission_basis_points / 100 + '%'],
        ['Estimated commission', currency.format(result.estimated_commission_cents / 100)]
      ]) {
        const card = document.createElement('div');
        const title = document.createElement('dt');
        const amount = document.createElement('dd');
        title.textContent = label;
        amount.textContent = value;
        card.append(title, amount);
        metrics.append(card);
      }
      status.textContent = 'Tracking started ' + new Date(result.starts_at).toLocaleDateString('en-US', { timeZone: 'America/New_York' }) + '.';
      review.hidden = false;
    } catch {
      if (version === requestVersion) status.textContent = 'Could not load your affiliate review. Please refresh to try again.';
    }
  }

  loadReview();
  hlxSupabase?.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      requestVersion++;
      metrics.replaceChildren();
      review.hidden = true;
      signIn.hidden = false;
      status.textContent = 'Sign in with your approved affiliate account.';
    }
  });
})();
