
import './style.css';

const $ = id => document.getElementById(id);

const DB_NAME = 'MangaStudioDB';

let database;
let project = null;
let panels = [];
let characters = [];

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', {
          keyPath: 'id'
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function saveData() {
  return new Promise((resolve, reject) => {
    if (!project) {
      resolve();
      return;
    }

    const transaction =
      database.transaction('projects', 'readwrite');

    transaction.objectStore('projects').put({
      ...project,
      panels,
      characters
    });

    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

function navigate(page) {
  document.querySelectorAll('.page').forEach(el => {
    el.classList.remove('active');
  });

  $(page).classList.add('active');
}

document.querySelectorAll('[data-page]').forEach(button => {
  button.addEventListener('click', () => {
    navigate(button.dataset.page);
  });
});

function createProject() {
  const name = prompt('Nama proyek manga:');

  if (!name || !name.trim()) return;

  project = {
    id: Date.now().toString(),
    name: name.trim(),
    created: new Date().toISOString()
  };

  panels = [];
  characters = [];

  saveData();

  $('projectInfo').textContent = project.name;

  navigate('story');
}

$('newProject').onclick = createProject;
$('createProject').onclick = createProject;

function splitStory(text) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(Boolean);
}

$('makePanels').onclick = async () => {
  if (!project) {
    alert('Buat proyek terlebih dahulu.');
    return;
  }

  const text = $('storyText').value.trim();

  if (!text) {
    alert('Masukkan cerita.');
    return;
  }

  const scenes = splitStory(text);

  panels = scenes.map((scene, index) => ({
    id: index + 1,
    description: scene,
    dialog: '',
    image: ''
  }));

  project.chapterTitle = $('chapterTitle').value;
  project.story = text;

  await saveData();
  renderPanels();

  navigate('editor');
};

function renderPanels() {
  const host = $('panelList');

  host.innerHTML = '';

  panels.forEach((panel, index) => {
    const article = document.createElement('article');
    article.className = 'panel';

    const heading = document.createElement('h3');
    heading.textContent = `Panel ${index + 1}`;

    const description = document.createElement('textarea');
    description.value = panel.description;

    const dialog = document.createElement('input');
    dialog.placeholder = 'Dialog / narasi';
    dialog.value = panel.dialog;

    const promptButton = document.createElement('button');
    promptButton.textContent = 'Kirim ke AI Studio';

    promptButton.onclick = () => {
      $('aiPrompt').value =
        'Black and white Japanese manga illustration, ' +
        'professional ink drawing, screentone shading, ' +
        'cinematic composition. Scene: ' +
        description.value +
        '. No text, no watermark.';

      navigate('ai');
    };

    description.onchange = async () => {
      panel.description = description.value;
      await saveData();
    };

    dialog.onchange = async () => {
      panel.dialog = dialog.value;
      await saveData();
    };

    article.append(
      heading,
      description,
      dialog,
      promptButton
    );

    if (panel.image) {
      const image = document.createElement('img');
      image.src = panel.image;
      article.append(image);
    }

    host.append(article);
  });
}

$('addCharacter').onclick = async () => {
  if (!project) {
    alert('Buat proyek terlebih dahulu.');
    return;
  }

  const name = $('characterName').value.trim();
  const description =
    $('characterDescription').value.trim();

  if (!name || !description) {
    alert('Lengkapi nama dan deskripsi karakter.');
    return;
  }

  characters.push({
    name,
    description
  });

  $('characterName').value = '';
  $('characterDescription').value = '';

  renderCharacters();
  await saveData();
};

function renderCharacters() {
  const host = $('characterList');
  host.innerHTML = '';

  characters.forEach(character => {
    const item = document.createElement('div');
    item.className = 'panel';

    const name = document.createElement('b');
    name.textContent = character.name;

    const description = document.createElement('p');
    description.textContent = character.description;

    item.append(name, description);
    host.append(item);
  });
}

$('generateAI').onclick = async () => {
  const endpoint = $('aiEndpoint').value.trim();
  const key = $('aiKey').value.trim();
  const model = $('aiModel').value.trim();
  const promptText = $('aiPrompt').value.trim();

  if (!endpoint || !promptText) {
    alert('Isi endpoint dan prompt AI.');
    return;
  }

  $('aiStatus').textContent = 'Menghubungi AI...';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(key ? {
          Authorization: `Bearer ${key}`
        } : {})
      },
      body: JSON.stringify({
        model,
        prompt: promptText,
        n: 1,
        size: '1024x1024',
        response_format: 'b64_json'
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const result = await response.json();
    const imageData = result.data?.[0];

    let imageURL;

    if (imageData?.b64_json) {
      imageURL =
        `data:image/png;base64,${imageData.b64_json}`;
    } else if (imageData?.url) {
      imageURL = imageData.url;
    } else {
      throw new Error('Format gambar tidak dikenali.');
    }

    const image = document.createElement('img');
    image.src = imageURL;

    $('aiResult').replaceChildren(image);
    $('aiStatus').textContent =
      'Ilustrasi berhasil dibuat.';

  } catch (error) {
    $('aiStatus').textContent =
      'Gagal: ' + error.message +
      '. Periksa endpoint, API key, kuota, dan CORS.';
  }
};

async function startApp() {
  database = await openDatabase();

  const transaction = database.transaction(
    'projects',
    'readonly'
  );

  const request =
    transaction.objectStore('projects').getAll();

  request.onsuccess = () => {
    const saved = request.result;

    if (saved.length) {
      const latest = saved[saved.length - 1];

      project = {
        id: latest.id,
        name: latest.name,
        created: latest.created,
        chapterTitle: latest.chapterTitle,
        story: latest.story
      };

      panels = latest.panels || [];
      characters = latest.characters || [];

      $('projectInfo').textContent = project.name;
      $('chapterTitle').value =
        project.chapterTitle || '';
      $('storyText').value = project.story || '';

      renderPanels();
      renderCharacters();
    }
  };
}

startApp().catch(error => {
  console.error(error);
  alert('Gagal membuka penyimpanan aplikasi.');
});
