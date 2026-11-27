const form = document.querySelector('#task-form');
const list = document.querySelector('#task-list');
const status = document.querySelector('#status');
const summary = document.querySelector('#summary');
const filter = document.querySelector('#filter');
const search = document.querySelector('#search');
const submitButton = document.querySelector('#submit-button');

let tasks = [];

const PRIORITY_WEIGHTS = {
  высокий: 3,
  high: 3,
  средний: 2,
  medium: 2,
  низкий: 1,
  low: 1,
};

function setStatus(message, kind = 'info') {
  status.textContent = message;
  status.dataset.kind = kind;
}


async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    let errorMessage = `Ошибка сервера (${response.status})`;
    try {
      const errorData = await response.json();
      if (errorData && errorData.error) {
        errorMessage = errorData.error;
      }
    } catch {
      // Ответ не содержит валидный JSON
    }
    throw new Error(errorMessage);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

// TODO 2: Фильтрация, сортировка по приоритету, счётчики и рендер карточек
function renderTasks() {
  const filterValue = filter.value;
  const searchQuery = search.value.trim().toLowerCase();

  // 1. Расчёт счётчиков по общему списку задач
  const totalCount = tasks.length;
  const doneCount = tasks.filter((task) => task.done).length;
  const activeCount = totalCount - doneCount;

  if (summary) {
    summary.textContent = `Всего: ${totalCount} | Активных: ${activeCount} | Выполненных: ${doneCount}`;
  }

  // 2. Совместная фильтрация по статусу и подстроке названия
  const filteredTasks = tasks.filter((task) => {
    const matchesStatus =
      filterValue === 'all' ||
      (filterValue === 'active' && !task.done) ||
      (filterValue === 'done' && task.done);

    const matchesSearch = task.title.toLowerCase().includes(searchQuery);

    return matchesStatus && matchesSearch;
  });

  // 3. Дополнительное задание: сортировка по приоритету (Высокий -> Средний -> Низкий)
  filteredTasks.sort((a, b) => {
    const weightA = PRIORITY_WEIGHTS[String(a.priority).toLowerCase()] || 0;
    const weightB = PRIORITY_WEIGHTS[String(b.priority).toLowerCase()] || 0;
    return weightB - weightA;
  });

  list.innerHTML = '';

  // 4. Заглушка для пустого состояния
  if (filteredTasks.length === 0) {
    const emptyState = document.createElement('p');
    emptyState.className = 'empty-state';
    emptyState.textContent =
      tasks.length === 0
        ? 'Список задач пуст. Добавьте первую задачу!'
        : 'По заданным фильтрам задач не найдено.';
    list.appendChild(emptyState);
    return;
  }

  // 5. Создание карточек через createElement и textContent
  const fragment = document.createDocumentFragment();

  filteredTasks.forEach((task) => {
    const card = document.createElement('article');
    card.className = 'task-card';
    if (task.done) {
      card.classList.add('done');
    }

    const titleEl = document.createElement('h3');
    titleEl.textContent = task.title;

    const metaEl = document.createElement('p');
    const statusText = task.done ? 'Выполнена' : 'Активна';
    metaEl.textContent = `Категория: ${task.category} | Приоритет: ${task.priority} | Статус: ${statusText}`;

    const actionsEl = document.createElement('div');
    actionsEl.className = 'task-actions';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.dataset.action = 'toggle';
    toggleBtn.dataset.id = task.id;
    toggleBtn.textContent = task.done ? 'Вернуть' : 'Выполнено';

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.dataset.action = 'delete';
    deleteBtn.dataset.id = task.id;
    deleteBtn.textContent = 'Удалить';

    actionsEl.append(toggleBtn, deleteBtn);
    card.append(titleEl, metaEl, actionsEl);
    fragment.appendChild(card);
  });

  list.appendChild(fragment);
}

// TODO 3: Загрузка списка задач (проверка массива items)
async function loadTasks() {
  setStatus('Загрузка списка задач...', 'info');
  try {
    const data = await apiRequest('/api/tasks');
    if (data && Array.isArray(data.items)) {
      tasks = data.items;
    } else if (Array.isArray(data)) {
      tasks = data;
    } else {
      throw new Error('Некорректный формат данных от сервера');
    }

    renderTasks();
    setStatus('Список задач актуален', 'success');
  } catch (error) {
    setStatus(`Не удалось загрузить задачи: ${error.message}`, 'error');
  }
}

// TODO 4: Создание новой задачи
form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const formData = new FormData(form);
  const title = (formData.get('title') || '').trim();
  const category = formData.get('category') || '';
  const priority = formData.get('priority') || '';

  // Клиентская защита от пустого или слишком короткого названия
  if (title.length < 3) {
    setStatus('Название задачи должно содержать минимум 3 символа', 'error');
    return;
  }

  submitButton.disabled = true;
  setStatus('Создание задачи...', 'info');

  try {
    await apiRequest('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({ title, category, priority }),
    });
    form.reset();
    await loadTasks();
    setStatus('Задача успешно добавлена', 'success');
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    submitButton.disabled = false;
  }
});

// TODO 5: Делегирование кликов по кнопкам внутри #task-list
list.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const { action, id } = button.dataset;
  const task = tasks.find((t) => String(t.id) === String(id));
  if (!task) return;

  button.disabled = true;

  try {
    if (action === 'toggle') {
      setStatus('Изменение статуса задачи...', 'info');
      await apiRequest(`/api/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ done: !task.done }),
      });
      await loadTasks();
      setStatus('Статус задачи обновлён', 'success');
    } else if (action === 'delete') {
      setStatus('Удаление задачи...', 'info');
      await apiRequest(`/api/tasks/${id}`, {
        method: 'DELETE',
      });
      await loadTasks();
      setStatus('Задача удалена', 'success');
    }
  } catch (error) {
    setStatus(error.message, 'error');
    button.disabled = false;
  }
});

filter.addEventListener('change', renderTasks);
search.addEventListener('input', renderTasks);
document.querySelector('#refresh-button').addEventListener('click', loadTasks);

// TODO 6: Начальная загрузка
loadTasks();
