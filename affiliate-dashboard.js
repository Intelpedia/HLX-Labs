(() => {
  const status = document.querySelector('#affiliateStatus');
  const review = document.querySelector('#affiliateReview');
  const signIn = document.querySelector('#affiliateSignIn');
  const metrics = document.querySelector('#affiliateMetrics');
  const monthRows = document.querySelector('#affiliateMonthlyRows');
  const monthStatus = document.querySelector('#affiliateMonthlyStatus');
  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  let requestVersion = 0;

  function renderMonths(months) {
    monthStatus.hidden = Array.isArray(months) && months.length > 0;
    if (!monthStatus.hidden) return;
    for (const [index, month] of months.entries()) {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = monthLabel.format(new Date(month.month + '-01T00:00:00Z'));
      if (index === 0) {
        const badge = document.createElement('span');
        badge.className = 'affiliate-current-month';
        badge.textContent = 'Current month';
        heading.append(badge);
      }
      row.append(heading);
      for (const value of [
        month.paid_orders.toLocaleString('en-US'),
        currency.format(month.product_sales_cents / 100),
        currency.format(month.estimated_commission_cents / 100)
      ]) {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
      monthRows.append(row);
    }
  }

  async function loadReview() {
    const version = ++requestVersion;
    review.hidden = true;
    metrics.replaceChildren();
    monthRows.replaceChildren();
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
      renderMonths(result.monthly);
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
      monthRows.replaceChildren();
      review.hidden = true;
      signIn.hidden = false;
      status.textContent = 'Sign in with your approved affiliate account.';
    }
  });
})();
