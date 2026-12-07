(() => {
  const flavors = {
    redline: {
      name: 'Redline', number: '01', taste: 'Tart Cherry', ingredient: 'Magnesium glycinate',
      occasion: 'Evening', action: 'Close the laptop.', color: '#E8B9BB', wrap: 'wrap-1.webp',
      note: 'A dusty pink band for the last open window of the day.'
    },
    overclock: {
      name: 'Overclock', number: '02', taste: 'Yuzu', ingredient: 'L-theanine',
      occasion: 'Study break', action: 'Leave one tab open.', color: '#F0DFA6', wrap: 'wrap-2.webp',
      note: 'A butter-yellow band for the stretch between the last class and the next deadline.'
    },
    idle: {
      name: 'Idle', number: '03', taste: 'Matcha Lime', ingredient: 'Electrolytes',
      occasion: 'After practice', action: 'Take the long way home.', color: '#BDCFB8', wrap: 'wrap-3.webp',
      note: 'A sage band for the walk home. The flavor brief pairs lime with a matcha-like green note from a tea-free flavoring.'
    }
  };
  const get = id => document.getElementById(id);
  const picker = get('flavor-picker');
  function showWrap() {
    const f = flavors[picker.querySelector(':checked').value];
    const copy = get('flavor-copy');
    copy.querySelector('h3').textContent = f.taste;
    const [ingredients, note] = copy.querySelectorAll('p');
    ingredients.textContent = f.ingredient + ' · ' + f.occasion;
    note.textContent = f.note;
    const image = get('wrap');
    image.src = f.wrap;
    const can = get('single-can');
    can.src = 'can-' + f.name.toLowerCase() + '.webp';
    can.alt = f.taste + ' ' + f.name + ' can with a pastel band and the Normal wordmark.';
    get('can-caption').textContent = f.name + ' / ' + f.taste;
    image.alt = f.name + ' wrap. ' + f.taste + ' front, with a ' + f.occasion.toLowerCase() + ' receipt reading “' + f.action + '” on the reverse.';
  }
  picker.addEventListener('change', showWrap);
  window.addEventListener('pageshow', showWrap);

  const inkPicker = get('ink-picker');
  const inks = { rose: 'Dusty Cherry', butter: 'Butter Yuzu', sage: 'Lime Sage', lilac: 'Lilac' };
  function showInk() {
    const ink = inkPicker.querySelector(':checked').value;
    get('ink-b').src = 'b-' + ink + '.png';
    get('ink-b').alt = 'The Normal B in ' + inks[ink] + ' ink on charcoal.';
    get('ink-name').textContent = inks[ink];
  }
  inkPicker.addEventListener('change', showInk);
  window.addEventListener('pageshow', showInk);

  const form = get('break-form');
  const issued = get('issued');
  let receipt = null;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const flavor = flavors[new FormData(form).get('moment')];
    const stamp = new Intl.DateTimeFormat(undefined, { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }).format(new Date());
    receipt = { flavor, stamp };
    get('r-date').textContent = stamp;
    get('r-occasion').textContent = flavor.occasion;
    get('r-flavor').textContent = flavor.name + ' / ' + flavor.taste;
    get('r-action').textContent = flavor.action;
    form.hidden = true;
    issued.hidden = false;
    get('ticket').classList.add('issued');
    issued.querySelector('h3').focus({preventScroll:true});
  });
  get('again').addEventListener('click', () => {
    receipt = null;
    issued.hidden = true;
    form.hidden = false;
    get('ticket').classList.remove('issued');
    get('r-date').textContent = 'Awaiting check-in';
    get('r-occasion').textContent = get('r-flavor').textContent = '—';
    get('r-action').textContent = 'Pick a moment at the break desk.';
    form.querySelector(':checked').focus({preventScroll:true});
  });

  // Inline the authored B so that exporting a receipt also works from a local file.
  const stampArt = new Image();
  stampArt.src = 'data:image/png;base64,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';
  get('save-receipt').addEventListener('click', async () => {
    if (!receipt) return;
    const { flavor, stamp } = receipt;
    const button = get('save-receipt');
    button.disabled = true;
    try {
      await Promise.all([document.fonts.ready, stampArt.decode()]);
      const canvas = document.createElement('canvas');
      canvas.width = 800; canvas.height = 1010;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = flavor.color;
      ctx.fillRect(0, 0, 800, 1010);
      ctx.fillStyle = '#F5F5F0';
      ctx.fillRect(44, 40, 712, 908);
      for (let x = 44; x < 756; x += 16) {
        ctx.beginPath(); ctx.moveTo(x,947); ctx.lineTo(x+8,956); ctx.lineTo(x+16,947); ctx.fill();
      }
      ctx.fillStyle = '#111111';
      ctx.drawImage(stampArt, 96, 90, 80, 104);
      ctx.font = '26px monospace';
      ctx.textAlign = 'right';
      ctx.fillText('BUZZKILL / BREAK DESK', 704, 131);
      ctx.fillText('BK-' + flavor.number, 704, 172);
      ctx.textAlign = 'left';
      ctx.font = '600 74px Saans, sans-serif';
      ctx.fillText('Break receipt', 96, 315);
      ctx.fillRect(96, 359, 608, 3);
      const rows = [['ISSUED', stamp], ['WHEN', flavor.occasion], ['FLAVOR', flavor.name + ' / ' + flavor.taste], ['CAFFEINE', '0 mg']];
      rows.forEach(([key, value], index) => {
        const y = 422 + 75 * index;
        ctx.textAlign = 'left'; ctx.font = '23px monospace'; ctx.fillText(key, 96, y);
        ctx.textAlign = 'right'; ctx.font = '500 29px Saans, sans-serif'; ctx.fillText(value, 704, y, 455);
      });
      ctx.fillRect(96, 700, 608, 3);
      ctx.textAlign = 'left';
      ctx.font = '500 42px Saans, sans-serif';
      ctx.fillText(flavor.action, 96, 792, 608);
      ctx.font = '23px monospace'; ctx.fillText('OFF DUTY', 96, 884);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Empty receipt');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = 'buzzkill-' + flavor.name.toLowerCase() + '-receipt.png';
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      issued.querySelector('p').textContent = 'Your receipt is on screen. Try saving it again.';
    } finally {
      button.disabled = false;
    }
  });
})();
