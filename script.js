// Supabase Configuration
let supabase = null;

// Application State
const state = {
    currentView: 'dashboard',
    tasks: [],
    filteredTasks: [],
    currentFilter: 'all',
    currentSort: 'created_at',
    editingTask: null,
    settings: {
        theme: 'light',
        notifications: true,
        supabaseUrl: '',
        supabaseKey: ''
    }
};

// DOM Elements - will be initialized after DOM loads
let elements = {};

// Global functions for task management
window.saveTask = async function() {
    console.log('saveTask called');
    
    // Get form values
    const title = document.getElementById('taskTitle').value.trim();
    const description = document.getElementById('taskDescription').value.trim();
    const priority = document.getElementById('taskPriority').value;
    const dueDate = document.getElementById('taskDueDate').value || null;
    const category = document.getElementById('taskCategory').value.trim();
    
    // Validate
    if (!title) {
        alert('Görev başlığı gereklidir!');
        return;
    }
    
    const taskData = {
        title: title,
        description: description,
        priority: priority,
        due_date: dueDate,
        category: category
    };
    
    console.log('Task data:', taskData);
    
    try {
        if (state.editingTask) {
            // Update existing task
            console.log('Updating task:', state.editingTask.id);
            await updateTaskInDB(state.editingTask.id, taskData);
        } else {
            // Create new task
            console.log('Creating new task');
            await createTaskInDB(taskData);
        }
        
        closeModal();
        await loadTasks(); // Reload tasks
        updateDashboard();
        
    } catch (error) {
        console.error('Error saving task:', error);
        alert('Görev kaydedilirken hata oluştu: ' + error.message);
    }
};

window.closeModal = function() {
    console.log('closeModal called');
    const modal = document.getElementById('taskModal');
    const form = document.getElementById('taskForm');
    
    if (modal) modal.classList.remove('active');
    if (form) form.reset();
    state.editingTask = null;
};

window.openTaskModal = function(task = null) {
    console.log('openTaskModal called', task);
    
    state.editingTask = task;
    
    if (task) {
        // Edit mode
        document.getElementById('modalTitle').textContent = 'Görevi Düzenle';
        document.getElementById('taskTitle').value = task.title;
        document.getElementById('taskDescription').value = task.description || '';
        document.getElementById('taskPriority').value = task.priority;
        document.getElementById('taskDueDate').value = task.due_date ? new Date(task.due_date).toISOString().slice(0, 16) : '';
        document.getElementById('taskCategory').value = task.category || '';
    } else {
        // Create mode
        document.getElementById('modalTitle').textContent = 'Yeni Görev';
        document.getElementById('taskForm').reset();
    }
    
    document.getElementById('taskModal').classList.add('active');
    document.getElementById('taskTitle').focus();
};

window.editTask = function(taskId) {
    console.log('editTask called:', taskId);
    const task = state.tasks.find(t => t.id == taskId);
    if (task) {
        openTaskModal(task);
    }
};

window.deleteTask = async function(taskId) {
    console.log('deleteTask called:', taskId);
    
    // Confirm dialog yerine console'da uyarı
    console.log('Deleting task with ID:', taskId);
    
    try {
        console.log('Calling deleteTaskFromDB with ID:', taskId);
        
        if (!supabase) {
            // Demo mode - remove from local state
            state.tasks = state.tasks.filter(t => t.id != taskId);
            state.filteredTasks = [...state.tasks];
            renderTasks();
            updateDashboard();
            alert('Görev silindi!');
            return;
        }
        
        showLoading();
        const { error } = await supabase
            .from('tasks')
            .delete()
            .eq('id', taskId);
        
        if (error) {
            console.error('Supabase delete error:', error);
            throw error;
        }
        
        console.log('Task deleted from Supabase, reloading tasks');
        await loadTasks();
        updateDashboard();
        alert('Görev başarıyla silindi!');
        
    } catch (error) {
        console.error('Error deleting task:', error);
        alert('Görev silinirken hata oluştu: ' + error.message);
    } finally {
        hideLoading();
    }
};

window.toggleTaskStatus = async function(taskId) {
    console.log('toggleTaskStatus called:', taskId);
    const task = state.tasks.find(t => t.id == taskId);
    if (!task) return;
    
    const newStatus = task.status === 'completed' ? 'pending' : 'completed';
    const updates = {
        status: newStatus,
        completed_at: newStatus === 'completed' ? new Date().toISOString() : null
    };
    
    try {
        await updateTaskInDB(taskId, updates);
        await loadTasks();
        updateDashboard();
    } catch (error) {
        console.error('Error updating task status:', error);
        alert('Görev durumu güncellenirken hata oluştu: ' + error.message);
    }
};

// Initialize Application
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
});

async function initializeApp() {
    // Initialize DOM elements after DOM is loaded
    elements = {
        sidebar: document.getElementById('sidebar'),
        sidebarToggle: document.getElementById('sidebarToggle'),
        mobileMenuToggle: document.getElementById('mobileMenuToggle'),
        navItems: document.querySelectorAll('.nav-item'),
        views: document.querySelectorAll('.view'),
        pageTitle: document.getElementById('pageTitle'),
        themeToggle: document.getElementById('themeToggle'),
        searchInput: document.getElementById('searchInput'),
        addTaskBtn: document.getElementById('addTaskBtn'),
        taskModal: document.getElementById('taskModal'),
        taskForm: document.getElementById('taskForm'),
        loading: document.getElementById('loading'),
        toastContainer: document.getElementById('toastContainer')
    };
    
    loadSettings();
    setupEventListeners();
    applyTheme();
    

    
    // Try to initialize Supabase if credentials are available
    if (state.settings.supabaseUrl && state.settings.supabaseKey) {
        initializeSupabase();
        await loadTasks();
    }
    
    updateDashboard();
    showView('dashboard');
}



function loadSettings() {
    const savedSettings = localStorage.getItem('taskflow-settings');
    if (savedSettings) {
        state.settings = { ...state.settings, ...JSON.parse(savedSettings) };
    }
    
    // Set form values
    document.getElementById('supabaseUrl').value = state.settings.supabaseUrl;
    document.getElementById('supabaseKey').value = state.settings.supabaseKey;
    document.getElementById('notificationsEnabled').checked = state.settings.notifications;
    document.querySelector(`input[name="theme"][value="${state.settings.theme}"]`).checked = true;
}

function saveSettings() {
    localStorage.setItem('taskflow-settings', JSON.stringify(state.settings));
}

function initializeSupabase() {
    try {
        supabase = window.supabase.createClient(
            state.settings.supabaseUrl,
            state.settings.supabaseKey
        );
        showToast('Supabase bağlantısı başarılı!', 'success');
    } catch (error) {
        console.error('Supabase initialization error:', error);
        showToast('Supabase bağlantı hatası!', 'error');
    }
}

function setupEventListeners() {
    // Navigation
    elements.navItems.forEach(item => {
        item.addEventListener('click', () => {
            const view = item.dataset.view;
            showView(view);
            setActiveNavItem(item);
        });
    });

    // Mobile menu toggle
    elements.mobileMenuToggle.addEventListener('click', () => {
        elements.sidebar.classList.toggle('active');
    });

    // Sidebar toggle
    elements.sidebarToggle.addEventListener('click', () => {
        elements.sidebar.classList.toggle('active');
    });

    // Theme toggle
    elements.themeToggle.addEventListener('click', toggleTheme);

    // Search
    elements.searchInput.addEventListener('input', handleSearch);

    // Add task button
    elements.addTaskBtn.addEventListener('click', () => window.openTaskModal());

    // Modal close (using onclick in HTML, no need for event listeners)
    



    // Task form submit prevention
    elements.taskForm.addEventListener('submit', (e) => {
        e.preventDefault();
        window.saveTask();
    });

    // Filter tabs
    document.querySelectorAll('.filter-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            const filter = tab.dataset.filter;
            setFilter(filter);
            setActiveFilterTab(tab);
        });
    });

    // Sort select
    document.getElementById('sortSelect').addEventListener('change', (e) => {
        state.currentSort = e.target.value;
        renderTasks();
    });

    // Settings
    document.getElementById('saveSettings').addEventListener('click', handleSaveSettings);

    // Theme radio buttons
    document.querySelectorAll('input[name="theme"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
            state.settings.theme = e.target.value;
            applyTheme();
            saveSettings();
        });
    });

    // Notifications toggle
    document.getElementById('notificationsEnabled').addEventListener('change', (e) => {
        state.settings.notifications = e.target.checked;
        saveSettings();
    });

    // Reports
    document.getElementById('generateReport').addEventListener('click', generateReport);

    // Close modal on outside click
    elements.taskModal.addEventListener('click', (e) => {
        if (e.target === elements.taskModal) {
            closeTaskModal();
        }
    });

    // Close sidebar on outside click (mobile)
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 768 && 
            !elements.sidebar.contains(e.target) && 
            !elements.mobileMenuToggle.contains(e.target) &&
            elements.sidebar.classList.contains('active')) {
            elements.sidebar.classList.remove('active');
        }
    });
}

function showView(viewName) {
    // Hide all views
    elements.views.forEach(view => view.classList.remove('active'));
    
    // Show selected view
    const targetView = document.getElementById(`${viewName}View`);
    if (targetView) {
        targetView.classList.add('active');
        state.currentView = viewName;
        
        // Update page title
        const titles = {
            dashboard: 'Dashboard',
            tasks: 'Görevler',
            reports: 'Raporlar',
            settings: 'Ayarlar'
        };
        elements.pageTitle.textContent = titles[viewName] || viewName;
        
        // Load view-specific data
        if (viewName === 'tasks') {
            renderTasks();
        } else if (viewName === 'dashboard') {
            updateDashboard();
        } else if (viewName === 'reports') {
            initializeReports();
        }
    }
}

function setActiveNavItem(activeItem) {
    elements.navItems.forEach(item => item.classList.remove('active'));
    activeItem.classList.add('active');
}

function setActiveFilterTab(activeTab) {
    document.querySelectorAll('.filter-tab').forEach(tab => tab.classList.remove('active'));
    activeTab.classList.add('active');
}

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    
    state.settings.theme = newTheme;
    applyTheme();
    saveSettings();
}

function applyTheme() {
    const theme = state.settings.theme;
    
    if (theme === 'auto') {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        document.documentElement.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
    } else {
        document.documentElement.setAttribute('data-theme', theme);
    }
    
    // Update theme toggle button
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const themeIcon = elements.themeToggle.querySelector('i');
    const themeText = elements.themeToggle.querySelector('span');
    
    if (isDark) {
        themeIcon.className = 'fas fa-sun';
        themeText.textContent = 'Açık Tema';
    } else {
        themeIcon.className = 'fas fa-moon';
        themeText.textContent = 'Karanlık Tema';
    }
}

function showLoading() {
    elements.loading.classList.add('active');
}

function hideLoading() {
    elements.loading.classList.remove('active');
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    
    elements.toastContainer.appendChild(toast);
    
    setTimeout(() => {
        toast.remove();
    }, 5000);
}

// Task Management
async function loadTasks() {
    console.log('loadTasks called, supabase:', !!supabase);
    
    if (!supabase) {
        console.log('No supabase connection, loading demo data');
        loadDemoData();
        return;
    }
    
    showLoading();
    try {
        console.log('Fetching tasks from Supabase...');
        const { data, error } = await supabase
            .from('tasks')
            .select('*')
            .order('created_at', { ascending: false });
        
        console.log('Supabase response:', { data, error });
        
        if (error) throw error;
        
        state.tasks = data || [];
        state.filteredTasks = [...state.tasks];
        console.log('Tasks loaded:', state.tasks.length);
        
        renderTasks();
        updateDashboard();
        
        if (state.tasks.length === 0) {
            console.log('No tasks found, loading demo data');
            loadDemoData();
        }
        
    } catch (error) {
        console.error('Error loading tasks:', error);
        showToast('Görevler yüklenirken hata oluştu: ' + error.message, 'error');
        
        // Load demo data if Supabase fails
        loadDemoData();
    } finally {
        hideLoading();
    }
}

function loadDemoData() {
    // Demo veriler kaldırıldı - boş liste
    state.tasks = [];
    state.filteredTasks = [];
    renderTasks();
    updateDashboard();
}

async function createTaskInDB(taskData) {
    if (!supabase) {
        // Demo mode - add to local state
        const newTask = {
            id: Date.now(),
            ...taskData,
            status: 'pending',
            created_at: new Date().toISOString(),
            completed_at: null
        };
        state.tasks.unshift(newTask);
        state.filteredTasks = [...state.tasks];
        renderTasks();
        updateDashboard();
        showToast('Görev eklendi!', 'success');
        return;
    }
    
    showLoading();
    try {
        const { data, error } = await supabase
            .from('tasks')
            .insert([{
                ...taskData,
                status: 'pending',
                created_at: new Date().toISOString()
            }])
            .select();
        
        if (error) throw error;
        
        state.tasks.unshift(data[0]);
        state.filteredTasks = [...state.tasks];
        renderTasks();
        updateDashboard();
        showToast('Görev başarıyla eklendi!', 'success');
        
    } catch (error) {
        console.error('Error creating task:', error);
        showToast('Görev eklenirken hata oluştu!', 'error');
    } finally {
        hideLoading();
    }
}

async function updateTaskInDB(taskId, updates) {
    if (!supabase) {
        // Demo mode - update local state
        const taskIndex = state.tasks.findIndex(t => t.id === taskId);
        if (taskIndex !== -1) {
            state.tasks[taskIndex] = { ...state.tasks[taskIndex], ...updates };
            state.filteredTasks = [...state.tasks];
            renderTasks();
            updateDashboard();
            showToast('Görev güncellendi!', 'success');
        }
        return;
    }
    
    showLoading();
    try {
        const { data, error } = await supabase
            .from('tasks')
            .update(updates)
            .eq('id', taskId)
            .select();
        
        if (error) throw error;
        
        const taskIndex = state.tasks.findIndex(t => t.id === taskId);
        if (taskIndex !== -1) {
            state.tasks[taskIndex] = data[0];
            state.filteredTasks = [...state.tasks];
            renderTasks();
            updateDashboard();
            showToast('Görev başarıyla güncellendi!', 'success');
        }
        
    } catch (error) {
        console.error('Error updating task:', error);
        showToast('Görev güncellenirken hata oluştu!', 'error');
    } finally {
        hideLoading();
    }
}

async function deleteTaskFromDB(taskId) {
    console.log('deleteTaskFromDB called with ID:', taskId);
    
    if (!supabase) {
        // Demo mode - remove from local state
        state.tasks = state.tasks.filter(t => t.id !== taskId);
        state.filteredTasks = [...state.tasks];
        renderTasks();
        updateDashboard();
        showToast('Görev silindi!', 'success');
        return;
    }
    
    showLoading();
    try {
        const { error } = await supabase
            .from('tasks')
            .delete()
            .eq('id', taskId);
        
        if (error) throw error;
        
        state.tasks = state.tasks.filter(t => t.id !== taskId);
        state.filteredTasks = [...state.tasks];
        renderTasks();
        updateDashboard();
        showToast('Görev başarıyla silindi!', 'success');
        
    } catch (error) {
        console.error('Error deleting task:', error);
        showToast('Görev silinirken hata oluştu!', 'error');
    } finally {
        hideLoading();
    }
}

async function toggleTaskStatus(taskId) {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;
    
    const newStatus = task.status === 'completed' ? 'pending' : 'completed';
    const updates = {
        status: newStatus,
        completed_at: newStatus === 'completed' ? new Date().toISOString() : null
    };
    
    await updateTask(taskId, updates);
}

function setFilter(filter) {
    state.currentFilter = filter;
    applyFilters();
}

function applyFilters() {
    let filtered = [...state.tasks];
    
    // Apply status filter
    if (state.currentFilter !== 'all') {
        if (state.currentFilter === 'overdue') {
            filtered = filtered.filter(task => {
                if (task.status === 'completed') return false;
                if (!task.due_date) return false;
                return new Date(task.due_date) < new Date();
            });
        } else {
            filtered = filtered.filter(task => task.status === state.currentFilter);
        }
    }
    
    // Apply search filter
    const searchTerm = elements.searchInput.value.toLowerCase();
    if (searchTerm) {
        filtered = filtered.filter(task => 
            task.title.toLowerCase().includes(searchTerm) ||
            task.description.toLowerCase().includes(searchTerm) ||
            task.category.toLowerCase().includes(searchTerm)
        );
    }
    
    state.filteredTasks = filtered;
    renderTasks();
}

function handleSearch() {
    applyFilters();
}

function renderTasks() {
    const tasksList = document.getElementById('tasksList');
    const recentTasksList = document.getElementById('recentTasksList');
    
    // Sort tasks
    const sortedTasks = [...state.filteredTasks].sort((a, b) => {
        switch (state.currentSort) {
            case 'due_date':
                if (!a.due_date && !b.due_date) return 0;
                if (!a.due_date) return 1;
                if (!b.due_date) return -1;
                return new Date(a.due_date) - new Date(b.due_date);
            case 'priority':
                const priorityOrder = { high: 3, medium: 2, low: 1 };
                return priorityOrder[b.priority] - priorityOrder[a.priority];
            case 'title':
                return a.title.localeCompare(b.title);
            default: // created_at
                return new Date(b.created_at) - new Date(a.created_at);
        }
    });
    
    // Render main tasks list
    if (tasksList) {
        if (sortedTasks.length === 0) {
            tasksList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">
                        <i class="fas fa-tasks"></i>
                    </div>
                    <h3>Henüz görev yok</h3>
                    <p>İlk görevinizi eklemek için "Yeni Görev" butonuna tıklayın</p>
                    <button class="btn-primary" onclick="window.openTaskModal()">
                        <i class="fas fa-plus"></i> İlk Görevinizi Ekleyin
                    </button>
                </div>
            `;
        } else {
            tasksList.innerHTML = sortedTasks.map(task => createTaskElement(task)).join('');
        }
    }
    
    // Render recent tasks (for dashboard)
    if (recentTasksList) {
        const recentTasks = state.tasks.slice(0, 5);
        if (recentTasks.length === 0) {
            recentTasksList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">
                        <i class="fas fa-clipboard-list"></i>
                    </div>
                    <h3>Görev listeniz boş</h3>
                    <p>Produktivitinizi artırmak için ilk görevinizi ekleyin</p>
                    <button class="btn-primary" onclick="window.openTaskModal()">
                        <i class="fas fa-plus"></i> Görev Ekle
                    </button>
                </div>
            `;
        } else {
            recentTasksList.innerHTML = recentTasks.map(task => createTaskElement(task, true)).join('');
        }
    }
}

function createTaskElement(task, isCompact = false) {
    const isOverdue = task.status !== 'completed' && task.due_date && new Date(task.due_date) < new Date();
    const dueDateFormatted = task.due_date ? formatDate(task.due_date) : '';
    
    return `
        <div class="task-item ${task.status} ${isOverdue ? 'overdue' : ''}" data-task-id="${task.id}">
            <div class="task-header">
                <div class="task-main">
                    <h3 class="task-title">${escapeHtml(task.title)}</h3>
                    ${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ''}
                </div>
                <div class="task-actions">
                    <button class="task-action complete" onclick="toggleTaskStatus(${task.id})" title="${task.status === 'completed' ? 'Tamamlanmadı olarak işaretle' : 'Tamamlandı olarak işaretle'}">
                        <i class="fas ${task.status === 'completed' ? 'fa-undo' : 'fa-check'}"></i>
                    </button>
                    <button class="task-action edit" onclick="editTask(${task.id})" title="Düzenle">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="task-action delete" onclick="deleteTask(${task.id})" title="Sil">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
            ${!isCompact ? `
                <div class="task-meta">
                    <span class="task-priority ${task.priority}">${getPriorityText(task.priority)}</span>
                    ${task.due_date ? `<span class="task-due-date"><i class="fas fa-calendar"></i> ${dueDateFormatted}</span>` : ''}
                    ${task.category ? `<span class="task-category">${escapeHtml(task.category)}</span>` : ''}
                </div>
            ` : ''}
        </div>
    `;
}

function getPriorityText(priority) {
    const priorities = {
        high: 'Yüksek',
        medium: 'Orta',
        low: 'Düşük'
    };
    return priorities[priority] || priority;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = date - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Bugün';
    if (diffDays === 1) return 'Yarın';
    if (diffDays === -1) return 'Dün';
    if (diffDays < 0) return `${Math.abs(diffDays)} gün önce`;
    if (diffDays < 7) return `${diffDays} gün sonra`;
    
    return date.toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'short',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function updateDashboard() {
    const totalTasks = state.tasks.length;
    const completedTasks = state.tasks.filter(t => t.status === 'completed').length;
    const pendingTasks = state.tasks.filter(t => t.status === 'pending').length;
    const overdueTasks = state.tasks.filter(t => {
        if (t.status === 'completed') return false;
        if (!t.due_date) return false;
        return new Date(t.due_date) < new Date();
    }).length;
    
    document.getElementById('totalTasks').textContent = totalTasks;
    document.getElementById('completedTasks').textContent = completedTasks;
    document.getElementById('pendingTasks').textContent = pendingTasks;
    document.getElementById('overdueTasks').textContent = overdueTasks;
}



// Settings Management
function handleSaveSettings() {
    const supabaseUrl = document.getElementById('supabaseUrl').value.trim();
    const supabaseKey = document.getElementById('supabaseKey').value.trim();
    
    if (supabaseUrl && supabaseKey) {
        state.settings.supabaseUrl = supabaseUrl;
        state.settings.supabaseKey = supabaseKey;
        saveSettings();
        
        // Reinitialize Supabase
        initializeSupabase();
        loadTasks();
        
        showToast('Ayarlar kaydedildi!', 'success');
    } else {
        showToast('Lütfen tüm alanları doldurun!', 'error');
    }
}

// Reports Management
function initializeReports() {
    const today = new Date();
    const lastWeek = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    document.getElementById('startDate').value = lastWeek.toISOString().split('T')[0];
    document.getElementById('endDate').value = today.toISOString().split('T')[0];
    
    generateReport();
}

function generateReport() {
    const startDate = new Date(document.getElementById('startDate').value);
    const endDate = new Date(document.getElementById('endDate').value);
    endDate.setHours(23, 59, 59, 999); // End of day
    
    // Filter tasks by date range
    const filteredTasks = state.tasks.filter(task => {
        const taskDate = new Date(task.created_at);
        return taskDate >= startDate && taskDate <= endDate;
    });
    
    // Generate grouped tasks
    generateGroupedTasks(filteredTasks);
}

function generateTasksChart(tasks) {
    const ctx = document.getElementById('tasksChart').getContext('2d');
    
    // Group tasks by date
    const tasksByDate = {};
    tasks.forEach(task => {
        const date = new Date(task.created_at).toISOString().split('T')[0];
        if (!tasksByDate[date]) {
            tasksByDate[date] = { total: 0, completed: 0 };
        }
        tasksByDate[date].total++;
        if (task.status === 'completed') {
            tasksByDate[date].completed++;
        }
    });
    
    const dates = Object.keys(tasksByDate).sort();
    const totalData = dates.map(date => tasksByDate[date].total);
    const completedData = dates.map(date => tasksByDate[date].completed);
    
    // Destroy existing chart if it exists
    if (window.tasksChart && typeof window.tasksChart.destroy === 'function') {
        window.tasksChart.destroy();
    }
    
    window.tasksChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: dates.map(date => new Date(date).toLocaleDateString('tr-TR')),
            datasets: [
                {
                    label: 'Toplam Görevler',
                    data: totalData,
                    borderColor: 'rgb(99, 102, 241)',
                    backgroundColor: 'rgba(99, 102, 241, 0.1)',
                    tension: 0.4
                },
                {
                    label: 'Tamamlanan Görevler',
                    data: completedData,
                    borderColor: 'rgb(16, 185, 129)',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    tension: 0.4
                }
            ]
        },
        options: {
            responsive: true,
            plugins: {
                title: {
                    display: true,
                    text: 'Görev İstatistikleri'
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}

function generateGroupedTasks(tasks) {
    const groupedTasksContainer = document.getElementById('groupedTasks');
    
    // Group tasks by date
    const tasksByDate = {};
    tasks.forEach(task => {
        const date = new Date(task.created_at).toISOString().split('T')[0];
        if (!tasksByDate[date]) {
            tasksByDate[date] = [];
        }
        tasksByDate[date].push(task);
    });
    
    const dates = Object.keys(tasksByDate).sort().reverse();
    
    if (dates.length === 0) {
        groupedTasksContainer.innerHTML = '<p>Seçilen tarih aralığında görev bulunamadı.</p>';
        return;
    }
    
    const html = dates.map(date => {
        const dateTasks = tasksByDate[date];
        const completedCount = dateTasks.filter(t => t.status === 'completed').length;
        
        return `
            <div class="date-group">
                <h3>${new Date(date).toLocaleDateString('tr-TR', { 
                    weekday: 'long', 
                    year: 'numeric', 
                    month: 'long', 
                    day: 'numeric' 
                })} (${dateTasks.length} görev, ${completedCount} tamamlandı)</h3>
                <div class="task-list">
                    ${dateTasks.map(task => createTaskElement(task)).join('')}
                </div>
            </div>
        `;
    }).join('');
    
    groupedTasksContainer.innerHTML = html;
}

// Auto-save functionality
let autoSaveTimeout;
function scheduleAutoSave() {
    clearTimeout(autoSaveTimeout);
    autoSaveTimeout = setTimeout(() => {
        saveSettings();
    }, 1000);
}

// Listen for system theme changes
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (state.settings.theme === 'auto') {
        applyTheme();
    }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    // Ctrl/Cmd + N: New task
    if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        e.preventDefault();
        openTaskModal();
    }
    
    // Escape: Close modal
    if (e.key === 'Escape') {
        if (elements.taskModal.classList.contains('active')) {
            closeTaskModal();
        }
    }
    
    // Ctrl/Cmd + /: Focus search
    if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        elements.searchInput.focus();
    }
});

// Service Worker for offline functionality (optional)
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .then(registration => {
                console.log('SW registered: ', registration);
            })
            .catch(registrationError => {
                console.log('SW registration failed: ', registrationError);
            });
    });
}