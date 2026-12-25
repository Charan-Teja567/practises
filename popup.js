// TTD Pilgrim Autofill - Dynamic Pilgrim Profiles

const generalFields = [
  'email',
  'city',
  'pincode',
  'state',
  'country'
];

const pilgrimFields = [
  'fullName',
  'age',
  'gender',
  'idType',
  'idNumber'
];

const container = document.getElementById('pilgrimsContainer');
const statusEl = document.getElementById('status');
const autoFillToggle = document.getElementById('autoFillToggle');

let pilgrims = [];

function escapeValue(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Create one pilgrim card
function createPilgrim(data = {}, index) {
  const card = document.createElement('div');

  card.className = 'pilgrim-card';

  card.innerHTML = `
    <div class="pilgrim-header">
      <h4>Pilgrim ${index + 1}</h4>

      ${
        index > 0
          ? '<button type="button" class="remove-pilgrim">Remove</button>'
          : ''
      }
    </div>

    <label>Name *</label>
    <input
      type="text"
      data-field="fullName"
      placeholder="Pilgrim Name"
      value="${escapeValue(data.fullName)}"
    >

    <label>Age *</label>
    <input
      type="number"
      data-field="age"
      placeholder="Age"
      value="${escapeValue(data.age)}"
    >

    <label>Gender *</label>
    <select data-field="gender">
      <option value="">Select</option>
      <option value="Male">Male</option>
      <option value="Female">Female</option>
      <option value="Other">Other</option>
    </select>

    <label>Photo ID Proof *</label>
    <select data-field="idType">
      <option value="">Select</option>
      <option value="Aadhaar Card">Aadhaar Card</option>
      <option value="Passport">Passport</option>
    </select>

    <label>Photo ID Number *</label>
    <input
      type="text"
      data-field="idNumber"
      placeholder="Photo ID Number"
      value="${escapeValue(data.idNumber)}"
    >
  `;

  card.querySelector('[data-field="gender"]').value =
    data.gender || '';

  card.querySelector('[data-field="idType"]').value =
    data.idType || '';

  const removeButton =
    card.querySelector('.remove-pilgrim');

  if (removeButton) {
    removeButton.addEventListener('click', () => {
      saveCurrentPilgrims();

      pilgrims.splice(index, 1);

      renderPilgrims();
    });
  }

  return card;
}

// Read all pilgrim cards
function saveCurrentPilgrims() {
  pilgrims = Array.from(
    container.querySelectorAll('.pilgrim-card')
  ).map(card => {
    const person = {};

    pilgrimFields.forEach(field => {
      const input = card.querySelector(
        `[data-field="${field}"]`
      );

      person[field] = input
        ? input.value.trim()
        : '';
    });

    return person;
  });
}

// Display all pilgrim cards
function renderPilgrims() {
  container.innerHTML = '';

  pilgrims.forEach((person, index) => {
    container.appendChild(
      createPilgrim(person, index)
    );
  });
}

// Read general details
function readGeneralDetails() {
  const profile = {};

  generalFields.forEach(field => {
    const input = document.getElementById(field);

    profile[field] = input
      ? input.value.trim()
      : '';
  });

  return profile;
}

function setStatus(message) {
  statusEl.textContent = message;
}

// Add pilgrim button
document
  .getElementById('addPilgrimBtn')
  .addEventListener('click', () => {

    saveCurrentPilgrims();

    pilgrims.push({
      fullName: '',
      age: '',
      gender: '',
      idType: '',
      idNumber: ''
    });

    renderPilgrims();
  });

// Load saved profile
// Also supports the old two-pilgrim format.
chrome.storage.local.get(
  ['ttdProfile', 'ttdAutoFill'],
  result => {

    const profile = result.ttdProfile || {};

    generalFields.forEach(field => {
      const input = document.getElementById(field);

      if (input) {
        input.value =
          profile[field] ||
          (field === 'country' ? 'India' : '');
      }
    });

    if (
      Array.isArray(profile.pilgrims) &&
      profile.pilgrims.length
    ) {
      pilgrims = profile.pilgrims;

    } else {

      pilgrims = [{
        fullName: profile.fullName || '',
        age: profile.age || '',
        gender: profile.gender || '',
        idType: profile.idType || '',
        idNumber: profile.idNumber || ''
      }];

      if (
        profile.p2_fullName ||
        profile.p2_age ||
        profile.p2_gender ||
        profile.p2_idType ||
        profile.p2_idNumber
      ) {
        pilgrims.push({
          fullName: profile.p2_fullName || '',
          age: profile.p2_age || '',
          gender: profile.p2_gender || '',
          idType: profile.p2_idType || '',
          idNumber: profile.p2_idNumber || ''
        });
      }
    }

    renderPilgrims();

    autoFillToggle.checked =
      !!result.ttdAutoFill;
  }
);

// Save all details
document
  .getElementById('saveBtn')
  .addEventListener('click', () => {

    saveCurrentPilgrims();

    const profile = {
      ...readGeneralDetails(),
      pilgrims
    };

    chrome.storage.local.set(
      {
        ttdProfile: profile,
        ttdAutoFill: autoFillToggle.checked
      },
      () => {

        setStatus(
          `Saved successfully! ${pilgrims.length} pilgrim(s) saved.`
        );

        setTimeout(() => {
          setStatus('');
        }, 3000);
      }
    );
  });

// Fill Now button
document
  .getElementById('fillBtn')
  .addEventListener('click', async () => {

    saveCurrentPilgrims();

    const profile = {
      ...readGeneralDetails(),
      pilgrims
    };

    chrome.storage.local.set(
      { ttdProfile: profile },
      async () => {

        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true
        });

        if (!tab?.id) {
          setStatus('No active tab found.');
          return;
        }

        chrome.tabs.sendMessage(
          tab.id,
          { action: 'FILL_NOW' },
          async () => {

            if (chrome.runtime.lastError) {
              try {

                await chrome.scripting.executeScript({
                  target: { tabId: tab.id },
                  files: ['page-bridge.js'],
                  world: 'MAIN'
                });

                await chrome.scripting.executeScript({
                  target: { tabId: tab.id },
                  files: ['content.js'],
                  world: 'ISOLATED'
                });

                setTimeout(() => {
                  chrome.tabs.sendMessage(
                    tab.id,
                    { action: 'FILL_NOW' }
                  );
                }, 300);

                setStatus('Fill command sent!');

              } catch (error) {

                setStatus(
                  'Open the TTD pilgrim-details page first.'
                );
              }

            } else {

              setStatus('Fill command sent!');
            }
          }
        );
      }
    );
  });

// Auto-fill toggle
autoFillToggle.addEventListener(
  'change',
  async () => {

    const enabled = autoFillToggle.checked;

    chrome.storage.local.set({
      ttdAutoFill: enabled
    });

    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true
    });

    if (tab?.id) {
      chrome.tabs.sendMessage(
        tab.id,
        {
          action: 'TOGGLE_AUTOFILL',
          enabled
        },
        () => {
          void chrome.runtime.lastError;
        }
      );
    }
  }
);