// The sign-in and first-password pages.
const form = document.querySelector('form'), problem = form.querySelector('.problem'), button = form.querySelector('button');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const { password, again } = Object.fromEntries(new FormData(form));
  if (again !== undefined && again !== password) { problem.textContent = 'The two passwords are not the same.'; return; }
  problem.textContent = ''; button.disabled = true;
  try {
    const answer = await fetch(form.dataset.action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
    if (answer.ok) { location.reload(); return; }
    problem.textContent = (await answer.json()).problems[0];
  } catch { problem.textContent = 'No connection. Please try again.'; }
  button.disabled = false;
});
