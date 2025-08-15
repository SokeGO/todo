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
    
    // Görselleri base64'e çevir
    const imageFiles = document.getElementById('taskImages').files;
    const images = [];
    
    if (imageFiles.length > 0) {
        for (let i = 0; i < imageFiles.length; i++) {
            const file = imageFiles[i];
            if (file.type.startsWith('image/') && file.size < 1024 * 1024) { // 1MB limit
                try {
                    const base64 = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = (e) => resolve(e.target.result);
                        reader.onerror = reject;
                        reader.readAsDataURL(file);
                    });
                    
                    images.push({
                        name: file.name,
                        data: base64,
                        size: file.size,
                        type: file.type
                    });
                } catch (error) {
                    console.error('Görsel yükleme hatası:', error);
                }
            } else if (file.size >= 1024 * 1024) {
                alert(`${file.name} çok büyük (1MB limit)`);
            }
        }
    }
    
    const taskData = {
        title: title,
        description: description,
        priority: priority,
        due_date: dueDate,
        category: category,
        images: images // Artık images kolonu var!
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
        // createTaskInDB zaten state'i güncelliyor ve render ediyor
        // Tekrar çağırmaya gerek yok
        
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
        // Create mode - varsayılan olarak bugünün tarihi
        document.getElementById('modalTitle').textContent = 'Yeni Görev';
        
        // Önce formu temizle
        document.getElementById('taskTitle').value = '';
        document.getElementById('taskDescription').value = '';
        document.getElementById('taskPriority').value = 'medium';
        document.getElementById('taskCategory').value = '';
        document.getElementById('taskImages').value = '';
        
        // Varsayılan olarak bugün + 2 saat ayarla ve "Bugün" butonunu aktif yap
        const today = new Date();
        today.setHours(today.getHours() + 2); // 2 saat sonra
        const todayString = today.toISOString().slice(0, 16);
        document.getElementById('taskDueDate').value = todayString;
        
        // "Bugün" butonunu aktif yap
        setTimeout(() => {
            document.querySelectorAll('.date-quick-btn').forEach(btn => btn.classList.remove('active'));
            const todayBtn = document.querySelector('.date-quick-btn[onclick="setTaskDate(\'today\')"]');
            if (todayBtn) todayBtn.classList.add('active');
        }, 10);
        
        // Image preview'ı temizle
        const imagePreview = document.getElementById('imagePreview');
        if (imagePreview) {
            imagePreview.innerHTML = '';
        }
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
    
    // Soft delete - geri dönüşüm kutusuna gönder
    console.log('Moving task to recycle bin:', taskId);
    
    try {
        if (!supabase) {
            // Demo mode - mark as deleted
            const taskIndex = state.tasks.findIndex(t => t.id == taskId);
            if (taskIndex !== -1) {
                state.tasks[taskIndex].deleted_at = new Date().toISOString();
                state.tasks[taskIndex].deleted_by = 'user';
                state.filteredTasks = state.tasks.filter(t => !t.deleted_at);
                renderTasks();
                updateDashboard();
                updateRecycleBadge();
                showToast('Görev geri dönüşüm kutusuna gönderildi!', 'info');
            }
            return;
        }
        
        showLoading();
        const { error } = await supabase
            .from('tasks')
            .update({ 
                deleted_at: new Date().toISOString(),
                deleted_by: 'user'
            })
            .eq('id', taskId);
        
        if (error) {
            console.error('Supabase soft delete error:', error);
            throw error;
        }
        
        console.log('Task moved to recycle bin');
        
        // Local state'den kaldır
        state.tasks = state.tasks.filter(t => t.id != taskId);
        state.filteredTasks = [...state.tasks];
        
        applyFilters();
        renderTasks();
        updateDashboard();
        updateRecycleBadge();
        
        showToast('Görev geri dönüşüm kutusuna gönderildi!', 'info');
        
    } catch (error) {
        console.error('Error moving task to recycle bin:', error);
        showToast('Görev silinirken hata oluştu: ' + error.message, 'error');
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
        // loadTasks çağrısını kaldırdık - sayfayı yenilemesin
        // await loadTasks();
        
        // Local state'i güncelle
        const taskIndex = state.tasks.findIndex(t => t.id == taskId);
        if (taskIndex !== -1) {
            state.tasks[taskIndex] = { ...state.tasks[taskIndex], ...updates };
            state.filteredTasks = [...state.tasks];
        }
        
        applyFilters();
        renderTasks();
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
    

    
    // Initialize Supabase with embedded credentials
    initializeSupabase();
    await loadTasks();
    
    updateDashboard();
    showView('dashboard');
    
    // Initialize mobile optimizations
    initializePullToRefresh();
    handleMobileKeyboard();
    
    // Re-initialize touch handlers on window resize
    window.addEventListener('resize', () => {
        if (window.innerWidth <= 768) {
            initializeTouchHandlers();
            if (!pullToRefreshHandler) {
                initializePullToRefresh();
            }
        }
    });
}



function loadSettings() {
    const savedSettings = localStorage.getItem('taskflow-settings');
    if (savedSettings) {
        state.settings = { ...state.settings, ...JSON.parse(savedSettings) };
    }
    
    // Set form values (Supabase ayarları kaldırıldı)
    document.getElementById('notificationsEnabled').checked = state.settings.notifications;
    document.querySelector(`input[name="theme"][value="${state.settings.theme}"]`).checked = true;
}

function saveSettings() {
    localStorage.setItem('taskflow-settings', JSON.stringify(state.settings));
}

function initializeSupabase() {
    try {
        // Sabit Supabase bilgileri
        const SUPABASE_URL = 'https://loplgcuhyzzevvrbvzih.supabase.co';
        const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxvcGxnY3VoeXp6ZXZ2cmJ2emloIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTUxNjUxODEsImV4cCI6MjA3MDc0MTE4MX0.5vS-kzgtxmMOxCsWUA4p9tGKz-FkHjobOKhhpi3NjK4'; // Dashboard'dan alacağınız yeni key
        
        // Key kontrolü kaldırıldı, direkt bağlan
        supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        console.log('Supabase bağlantısı başarılı');
    } catch (error) {
        console.error('Supabase initialization error:', error);
        showToast('Supabase bağlantı hatası!', 'error');
        supabase = null; // Demo modu için
    }
}

function setupEventListeners() {
    // Navigation
    elements.navItems.forEach(item => {
        item.addEventListener('click', () => {
            const view = item.dataset.view;
            showView(view);
            setActiveNavItem(item);
            
            // Mobilde sidebar'ı kapat
            if (window.innerWidth <= 768) {
                elements.sidebar.classList.remove('active');
            }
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
        console.log('Form submitted via event listener');
        window.saveTask();
    });
    
    // Modal close button - setTimeout ile DOM'un hazır olmasını bekle
    setTimeout(() => {
        const modalClose = document.getElementById('modalClose');
        if (modalClose) {
            modalClose.addEventListener('click', (e) => {
                e.preventDefault();
                console.log('Modal close button clicked');
                window.closeModal();
            });
        }
    }, 100);
    
    // Image upload preview
    document.getElementById('taskImages').addEventListener('change', handleImagePreview);
    
    // Kaydet butonu için backup event listener - KALDIRILDI (duplicate çağrı önlenmesi için)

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

    // Settings (Supabase ayarları kaldırıldı, sadece tema ayarları)
    const saveSettingsBtn = document.getElementById('saveSettings');
    if (saveSettingsBtn) {
        saveSettingsBtn.addEventListener('click', handleSaveSettings);
    }
    
    // Reset all data button
    const resetAllDataBtn = document.getElementById('resetAllData');
    if (resetAllDataBtn) {
        resetAllDataBtn.addEventListener('click', handleResetAllData);
    }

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
    document.getElementById('downloadWordReport').addEventListener('click', downloadWordReport);

    // Close modal on outside click
    elements.taskModal.addEventListener('click', (e) => {
        if (e.target === elements.taskModal) {
            window.closeModal();
        }
    });
    
    // Close image modal on outside click
    document.addEventListener('click', (e) => {
        const imageModal = document.getElementById('imageModal');
        if (imageModal && e.target === imageModal) {
            window.closeImageModal();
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
        
        // Close context menu on outside click
        const contextMenu = document.querySelector('.context-menu');
        if (contextMenu && !contextMenu.contains(e.target)) {
            hideContextMenu();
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
            recycle: 'Geri Dönüşüm Kutusu',
            settings: 'Ayarlar'
        };
        elements.pageTitle.textContent = titles[viewName] || viewName;
        
        // Load view-specific data
        if (viewName === 'tasks') {
            renderTasks();
        } else if (viewName === 'dashboard') {
            updateDashboard();
            initializeCompactCalendar();
        } else if (viewName === 'reports') {
            initializeReports();
        } else if (viewName === 'recycle') {
            loadRecycleBin();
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
    // Sadece önemli mesajları göster (error ve success)
    if (type !== 'error' && type !== 'success') {
        return; // info tipindeki mesajları gösterme
    }
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <div class="toast-content">
            <i class="fas ${type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}"></i>
            <span>${message}</span>
        </div>
        <button class="toast-close" onclick="this.parentElement.remove()">
            <i class="fas fa-times"></i>
        </button>
    `;
    
    elements.toastContainer.appendChild(toast);
    
    // Daha kısa süre göster (3 saniye)
    setTimeout(() => {
        if (toast.parentElement) {
            toast.remove();
        }
    }, 3000);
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
        applyFilters();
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
        
        // Sadece bir kez ekle ve render et
        if (data && data[0]) {
            state.tasks.unshift(data[0]);
            state.filteredTasks = [...state.tasks];
            applyFilters();
            renderTasks();
            updateDashboard();
            showToast('Görev başarıyla eklendi!', 'success');
        }
        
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
            
            // Initialize touch handlers for mobile
            if (window.innerWidth <= 768) {
                initializeTouchHandlers();
            }
        }
    }
    
    // Render recent tasks (for dashboard) - sadece bekleyen görevler
    if (recentTasksList) {
        const pendingTasks = state.tasks.filter(task => task.status === 'pending').slice(0, 5);
        if (pendingTasks.length === 0) {
            recentTasksList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">
                        <i class="fas fa-clock"></i>
                    </div>
                    <h3>Bekleyen görev yok</h3>
                    <p>Tüm görevleriniz tamamlanmış veya henüz görev eklenmemiş</p>
                    <button class="btn-primary" onclick="window.openTaskModal()">
                        <i class="fas fa-plus"></i> Yeni Görev Ekle
                    </button>
                </div>
            `;
        } else {
            recentTasksList.innerHTML = pendingTasks.map(task => createTaskElement(task, false)).join(''); // false = tam görünüm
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
            
            <!-- Görseller -->
            ${task.images && task.images.length > 0 ? `
                <div class="task-images">
                    ${task.images.map((img, index) => `
                        <div class="image-thumbnail" onclick="showImageModal('${img.data}', '${img.name}')" title="Görseli büyüt">
                            <img src="${img.data}" alt="${img.name}">
                            <div class="image-count-badge">${index + 1}</div>
                        </div>
                    `).join('')}
                    ${task.images.length > 4 ? `<div class="more-images">+${task.images.length - 4}</div>` : ''}
                </div>
            ` : ''}
            
            ${!isCompact ? `
                <div class="task-meta">
                    <span class="task-priority ${task.priority}">${getPriorityText(task.priority)}</span>
                    ${task.due_date ? `<span class="task-due-date"><i class="fas fa-calendar"></i> ${dueDateFormatted}</span>` : ''}
                    ${task.category ? `<span class="task-category">${escapeHtml(task.category)}</span>` : ''}
                    ${task.images && task.images.length > 0 ? `<span class="task-image-count"><i class="fas fa-image"></i> ${task.images.length}</span>` : ''}
                </div>
            ` : ''}
        </div>
    `;
}

// Image functions
window.showImageModal = function(imageSrc, imageName = 'Görsel') {
    // Create modal if not exists
    let imageModal = document.getElementById('imageModal');
    if (!imageModal) {
        imageModal = document.createElement('div');
        imageModal.id = 'imageModal';
        imageModal.className = 'image-modal';
        imageModal.innerHTML = `
            <div class="image-modal-content">
                <div class="image-modal-header">
                    <h3 id="imageModalTitle">${imageName}</h3>
                    <div class="image-modal-actions">
                        <button class="image-modal-btn" id="downloadImageBtn" title="İndir">
                            <i class="fas fa-download"></i>
                        </button>
                        <button class="modal-close" onclick="closeImageModal()" title="Kapat">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                </div>
                <div class="image-modal-body">
                    <img id="modalImage" src="${imageSrc}" alt="${imageName}">
                </div>
            </div>
        `;
        document.body.appendChild(imageModal);
        
        // Event listener ile indirme butonunu bağla
        const downloadBtn = imageModal.querySelector('#downloadImageBtn');
        downloadBtn.addEventListener('click', () => {
            console.log('Download button clicked');
            downloadImage(imageSrc, imageName);
        });
        
    } else {
        document.getElementById('imageModalTitle').textContent = imageName;
        document.getElementById('modalImage').src = imageSrc;
        document.getElementById('modalImage').alt = imageName;
        
        // Update download button event listener
        const downloadBtn = imageModal.querySelector('#downloadImageBtn');
        if (downloadBtn) {
            // Remove old event listeners
            downloadBtn.replaceWith(downloadBtn.cloneNode(true));
            const newDownloadBtn = imageModal.querySelector('#downloadImageBtn');
            newDownloadBtn.addEventListener('click', () => {
                console.log('Download button clicked (updated)');
                downloadImage(imageSrc, imageName);
            });
        }
    }
    
    imageModal.classList.add('active');
};

window.closeImageModal = function() {
    const imageModal = document.getElementById('imageModal');
    if (imageModal) {
        imageModal.classList.remove('active');
    }
};

window.downloadImage = function(imageSrc, imageName = 'image') {
    try {
        // Create download link
        const link = document.createElement('a');
        link.href = imageSrc;
        link.download = imageName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        showToast('Görsel indiriliyor...', 'success');
    } catch (error) {
        console.error('Download error:', error);
        showToast('Görsel indirilemedi!', 'error');
    }
};

// Task date picker functions
window.setTaskDate = function(dateType) {
    const today = new Date();
    const dateInput = document.getElementById('taskDueDate');
    
    // Remove active class from all buttons
    document.querySelectorAll('.date-quick-btn').forEach(btn => btn.classList.remove('active'));
    
    let targetDate = new Date();
    
    switch (dateType) {
        case 'today':
            targetDate = new Date();
            targetDate.setHours(targetDate.getHours() + 2); // 2 saat sonra
            event.target.classList.add('active');
            break;
        case 'tomorrow':
            targetDate = new Date();
            targetDate.setDate(targetDate.getDate() + 1);
            targetDate.setHours(9, 0, 0, 0); // Yarın sabah 9
            event.target.classList.add('active');
            break;
        case 'week':
            targetDate = new Date();
            targetDate.setDate(targetDate.getDate() + 7);
            targetDate.setHours(9, 0, 0, 0); // 1 hafta sonra sabah 9
            event.target.classList.add('active');
            break;
        case 'custom':
            // Özel tarih seçimi için input'u göster ve focus yap
            dateInput.focus();
            event.target.classList.add('active');
            return; // Tarih ayarlama, kullanıcı seçecek
    }
    
    // Tarihi input'a ayarla
    const dateString = targetDate.toISOString().slice(0, 16);
    dateInput.value = dateString;
};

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
    // Update legacy stats (if elements exist)
    const totalTasksEl = document.getElementById('totalTasks');
    const completedTasksEl = document.getElementById('completedTasks');
    const pendingTasksEl = document.getElementById('pendingTasks');
    const overdueTasksEl = document.getElementById('overdueTasks');
    
    if (totalTasksEl) {
        const totalTasks = state.tasks.length;
        const completedTasks = state.tasks.filter(t => t.status === 'completed').length;
        const pendingTasks = state.tasks.filter(t => t.status === 'pending').length;
        const overdueTasks = state.tasks.filter(t => {
            if (t.status === 'completed') return false;
            if (!t.due_date) return false;
            return new Date(t.due_date) < new Date();
        }).length;
        
        totalTasksEl.textContent = totalTasks;
        completedTasksEl.textContent = completedTasks;
        pendingTasksEl.textContent = pendingTasks;
        overdueTasksEl.textContent = overdueTasks;
    }

    
    // Update dashboard widgets if they exist
    if (dashboardManager) {
        dashboardManager.updateAllWidgets();
    }
}



// Settings Management (Supabase ayarları kaldırıldı)
function handleSaveSettings() {
    // Sadece tema ve bildirim ayarları kaydediliyor
    saveSettings();
    showToast('Ayarlar kaydedildi!', 'success');
}

// Reset all data function
async function handleResetAllData() {
    const confirmed = confirm('⚠️ TÜM VERİLER SİLİNECEK!\n\nBu işlem:\n• Tüm görevleri\n• Tüm istatistikleri\n• Geri dönüşüm kutusunu\n• Uygulama ayarlarını\n\nKalıcı olarak silecektir. Bu işlem geri alınamaz!\n\nDevam etmek istediğinizden emin misiniz?');
    
    if (!confirmed) return;
    
    const doubleConfirm = confirm('Son uyarı! Bu işlem GERİ ALINAMAZ.\n\nTüm verileriniz kalıcı olarak silinecek.\n\nGerçekten devam etmek istiyor musunuz?');
    
    if (!doubleConfirm) return;
    
    showLoading();
    
    try {
        if (supabase) {
            // Supabase'den tüm görevleri sil
            const { error } = await supabase
                .from('tasks')
                .delete()
                .neq('id', 0); // Tüm kayıtları sil
            
            if (error) {
                console.error('Supabase reset error:', error);
                // Hata olsa bile local'i temizle
            }
        }
        
        // Local storage'ı temizle
        localStorage.removeItem('taskflow-settings');
        localStorage.removeItem('taskflow-tasks');
        localStorage.removeItem('taskflow-recycle');
        
        // State'i sıfırla
        state.tasks = [];
        state.filteredTasks = [];
        state.currentFilter = 'all';
        state.currentSort = 'created_at';
        state.editingTask = null;
        state.settings = {
            theme: 'light',
            notifications: true,
            supabaseUrl: '',
            supabaseKey: ''
        };
        
        // UI'ı güncelle
        renderTasks();
        updateDashboard();
        updateRecycleBadge();
        loadSettings();
        applyTheme();
        
        showToast('Tüm veriler başarıyla sıfırlandı!', 'success');
        
        // Dashboard'a yönlendir
        showView('dashboard');
        
    } catch (error) {
        console.error('Reset error:', error);
        showToast('Veri sıfırlama sırasında hata oluştu: ' + error.message, 'error');
    } finally {
        hideLoading();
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

// Word Rapor İndirme
async function downloadWordReport() {
    const startDate = new Date(document.getElementById('startDate').value);
    const endDate = new Date(document.getElementById('endDate').value);
    endDate.setHours(23, 59, 59, 999);
    
    // Filter tasks by date range
    const filteredTasks = state.tasks.filter(task => {
        const taskDate = new Date(task.created_at);
        return taskDate >= startDate && taskDate <= endDate;
    });
    
    if (filteredTasks.length === 0) {
        alert('Seçilen tarih aralığında görev bulunamadı!');
        return;
    }
    
    try {
        showLoading();
        
        // docx.js kontrolü
        if (typeof docx === 'undefined') {
            alert('Word rapor kütüphanesi yüklenemedi. Basit metin raporu indiriliyor.');
            downloadTextReport(filteredTasks, startDate, endDate);
            return;
        }
        
        // Group tasks by date
        const tasksByDate = {};
        filteredTasks.forEach(task => {
            const date = new Date(task.created_at).toISOString().split('T')[0];
            if (!tasksByDate[date]) {
                tasksByDate[date] = [];
            }
            tasksByDate[date].push(task);
        });
        
        const dates = Object.keys(tasksByDate).sort().reverse();
        
        // Create Word document
        const doc = new docx.Document({
            sections: [{
                properties: {},
                children: [
                    // Title
                    new docx.Paragraph({
                        children: [
                            new docx.TextRun({
                                text: "TaskFlow Görev Raporu",
                                bold: true,
                                size: 32,
                                color: "6366f1"
                            })
                        ],
                        alignment: docx.AlignmentType.CENTER,
                        spacing: { after: 400 }
                    }),
                    
                    // Date range
                    new docx.Paragraph({
                        children: [
                            new docx.TextRun({
                                text: `Rapor Tarihi: ${startDate.toLocaleDateString('tr-TR')} - ${endDate.toLocaleDateString('tr-TR')}`,
                                italics: true
                            })
                        ],
                        alignment: docx.AlignmentType.CENTER,
                        spacing: { after: 400 }
                    }),
                    
                    // Summary
                    new docx.Paragraph({
                        children: [
                            new docx.TextRun({
                                text: "ÖZET",
                                bold: true,
                                size: 24
                            })
                        ],
                        spacing: { before: 200, after: 200 }
                    }),
                    
                    new docx.Paragraph({
                        children: [
                            new docx.TextRun({
                                text: `• Toplam Görev: ${filteredTasks.length}\n`
                            }),
                            new docx.TextRun({
                                text: `• Tamamlanan: ${filteredTasks.filter(t => t.status === 'completed').length}\n`
                            }),
                            new docx.TextRun({
                                text: `• Bekleyen: ${filteredTasks.filter(t => t.status === 'pending').length}\n`
                            })
                        ],
                        spacing: { after: 400 }
                    }),
                    
                    // Tasks by date
                    ...dates.flatMap(date => {
                        const dateTasks = tasksByDate[date];
                        const completedCount = dateTasks.filter(t => t.status === 'completed').length;
                        
                        return [
                            new docx.Paragraph({
                                children: [
                                    new docx.TextRun({
                                        text: `${new Date(date).toLocaleDateString('tr-TR', { 
                                            weekday: 'long', 
                                            year: 'numeric', 
                                            month: 'long', 
                                            day: 'numeric' 
                                        })} (${dateTasks.length} görev, ${completedCount} tamamlandı)`,
                                        bold: true,
                                        size: 20
                                    })
                                ],
                                spacing: { before: 300, after: 200 }
                            }),
                            
                            ...dateTasks.map(task => 
                                new docx.Paragraph({
                                    children: [
                                        new docx.TextRun({
                                            text: `${task.status === 'completed' ? '✓' : '○'} ${task.title}`,
                                            bold: task.status === 'completed'
                                        }),
                                        task.description ? new docx.TextRun({
                                            text: `\n   ${task.description}`,
                                            italics: true
                                        }) : new docx.TextRun({ text: "" }),
                                        new docx.TextRun({
                                            text: `\n   Öncelik: ${getPriorityText(task.priority)} | Kategori: ${task.category || 'Yok'}`,
                                            size: 18,
                                            color: "666666"
                                        })
                                    ],
                                    spacing: { after: 150 }
                                })
                            )
                        ];
                    })
                ]
            }]
        });
        
        // Generate and download
        const blob = await docx.Packer.toBlob(doc);
        const fileName = `TaskFlow_Rapor_${startDate.toISOString().split('T')[0]}_${endDate.toISOString().split('T')[0]}.docx`;
        
        saveAs(blob, fileName);
        
        showToast('Word raporu başarıyla indirildi!', 'success');
        
    } catch (error) {
        console.error('Word rapor hatası:', error);
        showToast('Rapor oluşturulurken hata oluştu!', 'error');
    } finally {
        hideLoading();
    }
}

// Basit Metin Raporu (Word alternatifi)
function downloadTextReport(filteredTasks, startDate, endDate) {
    const tasksByDate = {};
    filteredTasks.forEach(task => {
        const date = new Date(task.created_at).toISOString().split('T')[0];
        if (!tasksByDate[date]) {
            tasksByDate[date] = [];
        }
        tasksByDate[date].push(task);
    });
    
    const dates = Object.keys(tasksByDate).sort().reverse();
    
    let reportText = `TASKFLOW GÖREV RAPORU\n`;
    reportText += `========================\n\n`;
    reportText += `Rapor Tarihi: ${startDate.toLocaleDateString('tr-TR')} - ${endDate.toLocaleDateString('tr-TR')}\n\n`;
    reportText += `ÖZET:\n`;
    reportText += `• Toplam Görev: ${filteredTasks.length}\n`;
    reportText += `• Tamamlanan: ${filteredTasks.filter(t => t.status === 'completed').length}\n`;
    reportText += `• Bekleyen: ${filteredTasks.filter(t => t.status === 'pending').length}\n\n`;
    
    dates.forEach(date => {
        const dateTasks = tasksByDate[date];
        const completedCount = dateTasks.filter(t => t.status === 'completed').length;
        
        reportText += `${new Date(date).toLocaleDateString('tr-TR', { 
            weekday: 'long', 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric' 
        })} (${dateTasks.length} görev, ${completedCount} tamamlandı)\n`;
        reportText += `${'='.repeat(50)}\n`;
        
        dateTasks.forEach(task => {
            reportText += `${task.status === 'completed' ? '✓' : '○'} ${task.title}\n`;
            if (task.description) {
                reportText += `   ${task.description}\n`;
            }
            reportText += `   Öncelik: ${getPriorityText(task.priority)} | Kategori: ${task.category || 'Yok'}\n`;
            if (task.due_date) {
                reportText += `   Bitiş: ${new Date(task.due_date).toLocaleDateString('tr-TR')}\n`;
            }
            reportText += `\n`;
        });
        reportText += `\n`;
    });
    
    // Dosya olarak indir
    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const fileName = `TaskFlow_Rapor_${startDate.toISOString().split('T')[0]}_${endDate.toISOString().split('T')[0]}.txt`;
    
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = fileName;
    link.click();
    
    showToast('Metin raporu başarıyla indirildi!', 'success');
}

// Görsel Önizleme
function handleImagePreview(event) {
    const files = event.target.files;
    const preview = document.getElementById('imagePreview');
    preview.innerHTML = '';
    
    Array.from(files).forEach(file => {
        if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = function(e) {
                const img = document.createElement('img');
                img.src = e.target.result;
                img.style.width = '80px';
                img.style.height = '80px';
                img.style.objectFit = 'cover';
                img.style.borderRadius = '8px';
                img.style.border = '2px solid #e2e8f0';
                preview.appendChild(img);
            };
            reader.readAsDataURL(file);
        }
    });
}



// Geri Dönüşüm Kutusu Fonksiyonları
async function loadRecycleBin() {
    if (!supabase) {
        // Demo mode - show deleted tasks
        const deletedTasks = state.allTasks?.filter(t => t.deleted_at) || [];
        renderRecycleBin(deletedTasks);
        return;
    }
    
    try {
        showLoading();
        const { data, error } = await supabase
            .from('tasks')
            .select('*')
            .not('deleted_at', 'is', null)
            .order('deleted_at', { ascending: false });
        
        if (error) throw error;
        
        renderRecycleBin(data || []);
        
    } catch (error) {
        console.error('Error loading recycle bin:', error);
        showToast('Geri dönüşüm kutusu yüklenirken hata oluştu!', 'error');
    } finally {
        hideLoading();
    }
}

function renderRecycleBin(deletedTasks) {
    const recycleList = document.getElementById('recycleList');
    
    if (deletedTasks.length === 0) {
        recycleList.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">
                    <i class="fas fa-trash-restore"></i>
                </div>
                <h3>Geri dönüşüm kutusu boş</h3>
                <p>Silinen görevler burada görünecek</p>
            </div>
        `;
        return;
    }
    
    recycleList.innerHTML = deletedTasks.map(task => `
        <div class="task-item deleted" data-task-id="${task.id}">
            <div class="task-header">
                <div class="task-main">
                    <h3 class="task-title">${escapeHtml(task.title)}</h3>
                    ${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ''}
                    <div class="task-deleted-info">
                        <i class="fas fa-clock"></i>
                        <span>Silinme: ${formatDate(task.deleted_at)}</span>
                    </div>
                </div>
                <div class="task-actions">
                    <button class="task-action restore" onclick="restoreTask(${task.id})" title="Geri Yükle">
                        <i class="fas fa-undo"></i>
                    </button>
                    <button class="task-action delete-permanent" onclick="permanentDeleteTask(${task.id})" title="Kalıcı Sil">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        </div>
    `).join('');
}

window.restoreTask = async function(taskId) {
    console.log('Restoring task:', taskId);
    
    try {
        if (!supabase) {
            // Demo mode
            const taskIndex = state.allTasks?.findIndex(t => t.id == taskId);
            if (taskIndex !== -1) {
                delete state.allTasks[taskIndex].deleted_at;
                delete state.allTasks[taskIndex].deleted_by;
                state.tasks.push(state.allTasks[taskIndex]);
                state.filteredTasks = [...state.tasks];
                loadRecycleBin();
                renderTasks();
                updateDashboard();
                updateRecycleBadge();
                showToast('Görev geri yüklendi!', 'success');
            }
            return;
        }
        
        showLoading();
        const { error } = await supabase
            .from('tasks')
            .update({ 
                deleted_at: null,
                deleted_by: null
            })
            .eq('id', taskId);
        
        if (error) throw error;
        
        // Refresh both views
        await loadTasks();
        await loadRecycleBin();
        updateRecycleBadge();
        
        showToast('Görev başarıyla geri yüklendi!', 'success');
        
    } catch (error) {
        console.error('Error restoring task:', error);
        showToast('Görev geri yüklenirken hata oluştu!', 'error');
    } finally {
        hideLoading();
    }
};

window.permanentDeleteTask = async function(taskId) {
    if (!confirm('Bu görev kalıcı olarak silinecek. Bu işlem geri alınamaz. Emin misiniz?')) {
        return;
    }
    
    try {
        if (!supabase) {
            // Demo mode
            state.allTasks = state.allTasks?.filter(t => t.id != taskId) || [];
            loadRecycleBin();
            updateRecycleBadge();
            showToast('Görev kalıcı olarak silindi!', 'success');
            return;
        }
        
        showLoading();
        const { error } = await supabase
            .from('tasks')
            .delete()
            .eq('id', taskId);
        
        if (error) throw error;
        
        await loadRecycleBin();
        updateRecycleBadge();
        
        showToast('Görev kalıcı olarak silindi!', 'success');
        
    } catch (error) {
        console.error('Error permanently deleting task:', error);
        showToast('Görev silinirken hata oluştu!', 'error');
    } finally {
        hideLoading();
    }
};

function updateRecycleBadge() {
    // Bu fonksiyon geri dönüşüm kutusu badge'ini günceller
    // Şimdilik basit implementation
    const badge = document.getElementById('recycleBadge');
    if (badge) {
        // Badge güncellemesi için recycle bin count'u gerekli
        badge.style.display = 'none'; // Şimdilik gizli
    }
}

// Touch Handler Class for Mobile Optimizations
class TouchHandler {
    constructor(element) {
        this.element = element;
        this.startX = 0;
        this.startY = 0;
        this.currentX = 0;
        this.currentY = 0;
        this.threshold = 50;
        this.longPressTimer = null;
        this.longPressDelay = 500;
        this.isLongPress = false;
        this.isSwiping = false;
        
        this.setupTouchEvents();
    }
    
    setupTouchEvents() {
        this.element.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: false });
        this.element.addEventListener('touchmove', this.handleTouchMove.bind(this), { passive: false });
        this.element.addEventListener('touchend', this.handleTouchEnd.bind(this), { passive: false });
        this.element.addEventListener('touchcancel', this.handleTouchCancel.bind(this));
    }
    
    handleTouchStart(e) {
        const touch = e.touches[0];
        this.startX = touch.clientX;
        this.startY = touch.clientY;
        this.currentX = touch.clientX;
        this.currentY = touch.clientY;
        this.isLongPress = false;
        this.isSwiping = false;
        
        // Start long press timer
        this.longPressTimer = setTimeout(() => {
            this.isLongPress = true;
            this.handleLongPress(e);
        }, this.longPressDelay);
        
        // Add visual feedback
        this.element.classList.add('touch-active');
    }
    
    handleTouchMove(e) {
        if (!e.touches[0]) return;
        
        const touch = e.touches[0];
        this.currentX = touch.clientX;
        this.currentY = touch.clientY;
        
        const deltaX = this.currentX - this.startX;
        const deltaY = this.currentY - this.startY;
        
        // If moved significantly, cancel long press
        if (Math.abs(deltaX) > 10 || Math.abs(deltaY) > 10) {
            this.cancelLongPress();
        }
        
        // Handle swipe
        if (Math.abs(deltaX) > this.threshold && !this.isSwiping) {
            this.isSwiping = true;
            
            if (deltaX > 0) {
                this.handleSwipeRight(e);
            } else {
                this.handleSwipeLeft(e);
            }
        }
    }
    
    handleTouchEnd(e) {
        this.cancelLongPress();
        this.element.classList.remove('touch-active');
        
        // If it was a simple tap (not long press or swipe)
        if (!this.isLongPress && !this.isSwiping) {
            this.handleTap(e);
        }
        
        this.resetSwipe();
    }
    
    handleTouchCancel(e) {
        this.cancelLongPress();
        this.element.classList.remove('touch-active');
        this.resetSwipe();
    }
    
    cancelLongPress() {
        if (this.longPressTimer) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
        }
    }
    
    resetSwipe() {
        setTimeout(() => {
            this.isSwiping = false;
        }, 100);
    }
    
    handleTap(e) {
        // Override in subclass
        console.log('Tap detected');
    }
    
    handleLongPress(e) {
        // Override in subclass
        console.log('Long press detected');
        
        // Haptic feedback if available
        if (navigator.vibrate) {
            navigator.vibrate(50);
        }
    }
    
    handleSwipeLeft(e) {
        // Override in subclass
        console.log('Swipe left detected');
    }
    
    handleSwipeRight(e) {
        // Override in subclass
        console.log('Swipe right detected');
    }
}

// Task-specific Touch Handler
class TaskTouchHandler extends TouchHandler {
    constructor(element, taskId) {
        super(element);
        this.taskId = taskId;
    }
    
    handleSwipeLeft(e) {
        e.preventDefault();
        this.showActionButtons();
    }
    
    handleSwipeRight(e) {
        e.preventDefault();
        this.quickComplete();
    }
    
    handleLongPress(e) {
        super.handleLongPress(e);
        this.showContextMenu(e);
    }
    
    showActionButtons() {
        // Remove existing action buttons
        document.querySelectorAll('.task-swipe-actions').forEach(el => el.remove());
        
        // Create action buttons
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'task-swipe-actions';
        actionsDiv.innerHTML = `
            <button class="swipe-action complete" onclick="toggleTaskStatus(${this.taskId})">
                <i class="fas fa-check"></i>
            </button>
            <button class="swipe-action edit" onclick="editTask(${this.taskId})">
                <i class="fas fa-edit"></i>
            </button>
            <button class="swipe-action delete" onclick="deleteTask(${this.taskId})">
                <i class="fas fa-trash"></i>
            </button>
        `;
        
        this.element.appendChild(actionsDiv);
        this.element.classList.add('swiped');
        
        // Auto-hide after 3 seconds
        setTimeout(() => {
            this.hideActionButtons();
        }, 3000);
    }
    
    hideActionButtons() {
        const actions = this.element.querySelector('.task-swipe-actions');
        if (actions) {
            actions.remove();
        }
        this.element.classList.remove('swiped');
    }
    
    quickComplete() {
        // Quick complete with animation
        this.element.style.transform = 'translateX(100%)';
        this.element.style.opacity = '0.5';
        
        setTimeout(() => {
            toggleTaskStatus(this.taskId);
            this.element.style.transform = '';
            this.element.style.opacity = '';
        }, 300);
    }
    
    showContextMenu(e) {
        // Create context menu
        const existingMenu = document.querySelector('.context-menu');
        if (existingMenu) existingMenu.remove();
        
        const menu = document.createElement('div');
        menu.className = 'context-menu';
        menu.innerHTML = `
            <div class="context-menu-item" onclick="toggleTaskStatus(${this.taskId}); hideContextMenu();">
                <i class="fas fa-check"></i> Tamamla/Geri Al
            </div>
            <div class="context-menu-item" onclick="editTask(${this.taskId}); hideContextMenu();">
                <i class="fas fa-edit"></i> Düzenle
            </div>
            <div class="context-menu-item" onclick="deleteTask(${this.taskId}); hideContextMenu();">
                <i class="fas fa-trash"></i> Sil
            </div>
            <div class="context-menu-item" onclick="hideContextMenu();">
                <i class="fas fa-times"></i> İptal
            </div>
        `;
        
        // Position menu
        const rect = this.element.getBoundingClientRect();
        menu.style.position = 'fixed';
        menu.style.top = rect.top + 'px';
        menu.style.left = rect.left + 'px';
        menu.style.zIndex = '9999';
        
        document.body.appendChild(menu);
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            hideContextMenu();
        }, 5000);
    }
}

// Global context menu functions
window.hideContextMenu = function() {
    const menu = document.querySelector('.context-menu');
    if (menu) {
        menu.remove();
    }
};

// Pull-to-Refresh Handler
class PullToRefreshHandler {
    constructor(container) {
        this.container = container;
        this.startY = 0;
        this.currentY = 0;
        this.threshold = 80;
        this.isRefreshing = false;
        this.refreshIndicator = null;
        
        this.setupPullToRefresh();
    }
    
    setupPullToRefresh() {
        this.container.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: false });
        this.container.addEventListener('touchmove', this.handleTouchMove.bind(this), { passive: false });
        this.container.addEventListener('touchend', this.handleTouchEnd.bind(this), { passive: false });
    }
    
    handleTouchStart(e) {
        if (this.container.scrollTop === 0) {
            this.startY = e.touches[0].clientY;
        }
    }
    
    handleTouchMove(e) {
        if (this.container.scrollTop === 0 && !this.isRefreshing) {
            this.currentY = e.touches[0].clientY;
            const pullDistance = this.currentY - this.startY;
            
            if (pullDistance > 0) {
                e.preventDefault();
                this.showRefreshIndicator(pullDistance);
            }
        }
    }
    
    handleTouchEnd(e) {
        const pullDistance = this.currentY - this.startY;
        
        if (pullDistance > this.threshold && !this.isRefreshing) {
            this.triggerRefresh();
        } else {
            this.hideRefreshIndicator();
        }
    }
    
    showRefreshIndicator(distance) {
        if (!this.refreshIndicator) {
            this.refreshIndicator = document.createElement('div');
            this.refreshIndicator.className = 'pull-refresh-indicator';
            this.refreshIndicator.innerHTML = `
                <div class="refresh-spinner">
                    <i class="fas fa-sync-alt"></i>
                </div>
                <span class="refresh-text">Yenilemek için çekin</span>
            `;
            this.container.insertBefore(this.refreshIndicator, this.container.firstChild);
        }
        
        const progress = Math.min(distance / this.threshold, 1);
        this.refreshIndicator.style.height = Math.min(distance, this.threshold) + 'px';
        this.refreshIndicator.style.opacity = progress;
        
        if (distance > this.threshold) {
            this.refreshIndicator.querySelector('.refresh-text').textContent = 'Bırakın';
            this.refreshIndicator.classList.add('ready');
        } else {
            this.refreshIndicator.querySelector('.refresh-text').textContent = 'Yenilemek için çekin';
            this.refreshIndicator.classList.remove('ready');
        }
    }
    
    async triggerRefresh() {
        if (this.isRefreshing) return;
        
        this.isRefreshing = true;
        this.refreshIndicator.querySelector('.refresh-text').textContent = 'Yenileniyor...';
        this.refreshIndicator.classList.add('refreshing');
        
        // Haptic feedback
        if (navigator.vibrate) {
            navigator.vibrate(30);
        }
        
        try {
            // Refresh data based on current view
            if (state.currentView === 'tasks') {
                await loadTasks();
            } else if (state.currentView === 'recycle') {
                await loadRecycleBin();
            } else if (state.currentView === 'dashboard') {
                await loadTasks();
                updateDashboard();
            }
            
            showToast('Veriler yenilendi!', 'success');
            
        } catch (error) {
            console.error('Refresh error:', error);
            showToast('Yenileme sırasında hata oluştu!', 'error');
        }
        
        setTimeout(() => {
            this.hideRefreshIndicator();
            this.isRefreshing = false;
        }, 1000);
    }
    
    hideRefreshIndicator() {
        if (this.refreshIndicator) {
            this.refreshIndicator.style.height = '0px';
            this.refreshIndicator.style.opacity = '0';
            
            setTimeout(() => {
                if (this.refreshIndicator && this.refreshIndicator.parentNode) {
                    this.refreshIndicator.parentNode.removeChild(this.refreshIndicator);
                    this.refreshIndicator = null;
                }
            }, 300);
        }
    }
}

// Initialize Touch Handlers for Mobile
function initializeTouchHandlers() {
    const taskItems = document.querySelectorAll('.task-item[data-task-id]');
    
    taskItems.forEach(item => {
        const taskId = item.dataset.taskId;
        if (taskId && !item.touchHandler) {
            item.touchHandler = new TaskTouchHandler(item, parseInt(taskId));
        }
    });
}

// Initialize Pull-to-Refresh
let pullToRefreshHandler = null;

function initializePullToRefresh() {
    if (window.innerWidth <= 768) {
        const mainContent = document.querySelector('.main-content');
        if (mainContent && !pullToRefreshHandler) {
            pullToRefreshHandler = new PullToRefreshHandler(mainContent);
        }
    }
}

// Mobile Keyboard Handler
function handleMobileKeyboard() {
    if (window.innerWidth <= 768) {
        const inputs = document.querySelectorAll('input, textarea');
        
        inputs.forEach(input => {
            input.addEventListener('focus', () => {
                // Scroll to input when keyboard appears
                setTimeout(() => {
                    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 300);
            });
        });
    }
}

// Dashboard Widget System
class DashboardWidget {
    constructor(type, config = {}) {
        this.type = type;
        this.config = {
            title: config.title || 'Widget',
            size: config.size || 'medium', // small, medium, large
            position: config.position || { x: 0, y: 0 },
            ...config
        };
        this.element = null;
        this.data = null;
    }
    
    render() {
        const widget = document.createElement('div');
        widget.className = `dashboard-widget ${this.type}-widget ${this.config.size}`;
        widget.innerHTML = this.getContent();
        
        this.element = widget;
        this.bindEvents();
        return widget;
    }
    
    getContent() {
        switch(this.type) {
            case 'productivity-chart':
                return this.renderProductivityChart();
            case 'calendar':
                return this.renderCalendar();
            case 'achievements':
                return this.renderAchievements();
            case 'quick-stats':
                return this.renderQuickStats();
            case 'recent-activity':
                return this.renderRecentActivity();
            case 'overdue-tasks':
                return this.renderOverdueTasks();
            default:
                return this.renderDefault();
        }
    }
    
    // Produktivite chart kaldırıldı
    
    renderCalendar() {
        const today = new Date();
        const currentMonth = today.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
        
        return `
            <div class="widget-header">
                <h3><i class="fas fa-calendar"></i> ${this.config.title}</h3>
                <button class="widget-menu" onclick="toggleWidgetMenu(this)">
                    <i class="fas fa-ellipsis-v"></i>
                </button>
            </div>
            <div class="widget-content">
                <div class="calendar-header">
                    <button class="calendar-nav" onclick="changeMonth(-1)">
                        <i class="fas fa-chevron-left"></i>
                    </button>
                    <h4 id="calendarMonth">${currentMonth}</h4>
                    <button class="calendar-nav" onclick="changeMonth(1)">
                        <i class="fas fa-chevron-right"></i>
                    </button>
                </div>
                <div class="calendar-grid" id="calendarGrid">
                    <!-- Calendar will be generated here -->
                </div>
            </div>
        `;
    }
    
    renderAchievements() {
        return `
            <div class="widget-header">
                <h3><i class="fas fa-trophy"></i> ${this.config.title}</h3>
                <button class="widget-menu" onclick="toggleWidgetMenu(this)">
                    <i class="fas fa-ellipsis-v"></i>
                </button>
            </div>
            <div class="widget-content">
                <div class="achievements-list" id="achievementsList">
                    <!-- Achievements will be loaded here -->
                </div>
            </div>
        `;
    }
    
    renderQuickStats() {
        return `
            <div class="widget-header">
                <h3><i class="fas fa-tachometer-alt"></i> ${this.config.title}</h3>
                <button class="widget-menu" onclick="toggleWidgetMenu(this)">
                    <i class="fas fa-ellipsis-v"></i>
                </button>
            </div>
            <div class="widget-content">
                <div class="quick-stats-grid">
                    <div class="quick-stat">
                        <div class="stat-icon today">
                            <i class="fas fa-calendar-day"></i>
                        </div>
                        <div class="stat-info">
                            <span class="stat-number" id="todayTasksCount">0</span>
                            <span class="stat-label">Bugün</span>
                        </div>
                    </div>
                    <div class="quick-stat">
                        <div class="stat-icon week">
                            <i class="fas fa-calendar-week"></i>
                        </div>
                        <div class="stat-info">
                            <span class="stat-number" id="weekTasksCount">0</span>
                            <span class="stat-label">Bu Hafta</span>
                        </div>
                    </div>
                    <div class="quick-stat">
                        <div class="stat-icon overdue">
                            <i class="fas fa-exclamation-triangle"></i>
                        </div>
                        <div class="stat-info">
                            <span class="stat-number" id="overdueTasksCount">0</span>
                            <span class="stat-label">Geciken</span>
                        </div>
                    </div>
                    <div class="quick-stat">
                        <div class="stat-icon completed">
                            <i class="fas fa-check-circle"></i>
                        </div>
                        <div class="stat-info">
                            <span class="stat-number" id="completionRate">0%</span>
                            <span class="stat-label">Tamamlanma</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
    
    renderRecentActivity() {
        return `
            <div class="widget-header">
                <h3><i class="fas fa-history"></i> ${this.config.title}</h3>
                <button class="widget-menu" onclick="toggleWidgetMenu(this)">
                    <i class="fas fa-ellipsis-v"></i>
                </button>
            </div>
            <div class="widget-content">
                <div class="activity-list" id="activityList">
                    <!-- Recent activities will be loaded here -->
                </div>
            </div>
        `;
    }
    
    renderOverdueTasks() {
        return `
            <div class="widget-header">
                <h3><i class="fas fa-exclamation-circle"></i> ${this.config.title}</h3>
                <button class="widget-menu" onclick="toggleWidgetMenu(this)">
                    <i class="fas fa-ellipsis-v"></i>
                </button>
            </div>
            <div class="widget-content">
                <div class="overdue-list" id="overdueList">
                    <!-- Overdue tasks will be loaded here -->
                </div>
            </div>
        `;
    }
    
    renderDefault() {
        return `
            <div class="widget-header">
                <h3>${this.config.title}</h3>
                <button class="widget-menu" onclick="toggleWidgetMenu(this)">
                    <i class="fas fa-ellipsis-v"></i>
                </button>
            </div>
            <div class="widget-content">
                <p>Widget içeriği yükleniyor...</p>
            </div>
        `;
    }
    
    // Widget binding basitleştirildi
    
    initCalendar() {
        setTimeout(() => {
            this.generateCalendar();
        }, 100);
    }
    
    generateCalendar() {
        const grid = this.element.querySelector('#calendarGrid');
        const today = new Date();
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        
        let html = '<div class="calendar-weekdays">';
        const weekdays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
        weekdays.forEach(day => {
            html += `<div class="weekday">${day}</div>`;
        });
        html += '</div><div class="calendar-days">';
        
        // Empty cells for days before month starts
        const startDay = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;
        for (let i = 0; i < startDay; i++) {
            html += '<div class="calendar-day empty"></div>';
        }
        
        // Days of the month
        for (let day = 1; day <= lastDay.getDate(); day++) {
            const date = new Date(today.getFullYear(), today.getMonth(), day);
            const isToday = date.toDateString() === today.toDateString();
            
            // Check if there are tasks on this day
            const dayTasks = state.tasks.filter(task => {
                if (!task.due_date) return false;
                const taskDate = new Date(task.due_date);
                return taskDate.toDateString() === date.toDateString();
            });
            
            const hasOverdue = dayTasks.some(task => 
                task.status !== 'completed' && new Date(task.due_date) < today
            );
            
            html += `
                <div class="calendar-day ${isToday ? 'today' : ''} ${dayTasks.length > 0 ? 'has-tasks' : ''} ${hasOverdue ? 'has-overdue' : ''}" 
                     onclick="showDayTasks('${date.toISOString()}')">
                    <span class="day-number">${day}</span>
                    ${dayTasks.length > 0 ? `<span class="task-count">${dayTasks.length}</span>` : ''}
                </div>
            `;
        }
        
        html += '</div>';
        grid.innerHTML = html;
    }
    
    updateData() {
        // Update widget data based on type
        if (this.type === 'quick-stats') {
            this.updateQuickStats();
        } else if (this.type === 'achievements') {
            this.updateAchievements();
        } else if (this.type === 'recent-activity') {
            this.updateRecentActivity();
        } else if (this.type === 'overdue-tasks') {
            this.updateOverdueTasks();
        }
    }
    
    updateQuickStats() {
        const today = new Date();
        const startOfWeek = new Date(today.setDate(today.getDate() - today.getDay() + 1));
        
        // Today's tasks
        const todayTasks = state.tasks.filter(task => {
            if (!task.due_date) return false;
            const taskDate = new Date(task.due_date);
            return taskDate.toDateString() === new Date().toDateString();
        });
        
        // This week's tasks
        const weekTasks = state.tasks.filter(task => {
            if (!task.due_date) return false;
            const taskDate = new Date(task.due_date);
            return taskDate >= startOfWeek;
        });
        
        // Overdue tasks
        const overdueTasks = state.tasks.filter(task => {
            if (task.status === 'completed' || !task.due_date) return false;
            return new Date(task.due_date) < new Date();
        });
        
        // Completion rate
        const completedTasks = state.tasks.filter(task => task.status === 'completed').length;
        const completionRate = state.tasks.length > 0 ? 
            Math.round((completedTasks / state.tasks.length) * 100) : 0;
        
        // Update UI
        const todayCount = this.element.querySelector('#todayTasksCount');
        const weekCount = this.element.querySelector('#weekTasksCount');
        const overdueCount = this.element.querySelector('#overdueTasksCount');
        const completionRateEl = this.element.querySelector('#completionRate');
        
        if (todayCount) todayCount.textContent = todayTasks.length;
        if (weekCount) weekCount.textContent = weekTasks.length;
        if (overdueCount) overdueCount.textContent = overdueTasks.length;
        if (completionRateEl) completionRateEl.textContent = completionRate + '%';
    }
    
    updateAchievements() {
        const achievementsList = this.element.querySelector('#achievementsList');
        if (!achievementsList) return;
        
        const achievements = this.calculateAchievements();
        
        achievementsList.innerHTML = achievements.map(achievement => `
            <div class="achievement-item ${achievement.unlocked ? 'unlocked' : 'locked'}">
                <div class="achievement-icon">
                    <i class="fas ${achievement.icon}"></i>
                </div>
                <div class="achievement-info">
                    <h4>${achievement.title}</h4>
                    <p>${achievement.description}</p>
                    ${achievement.progress ? `
                        <div class="achievement-progress">
                            <div class="progress-bar">
                                <div class="progress-fill" style="width: ${achievement.progress}%"></div>
                            </div>
                            <span class="progress-text">${achievement.progress}%</span>
                        </div>
                    ` : ''}
                </div>
            </div>
        `).join('');
    }
    
    calculateAchievements() {
        const completedTasks = state.tasks.filter(task => task.status === 'completed').length;
        const totalTasks = state.tasks.length;
        
        return [
            {
                title: 'İlk Adım',
                description: 'İlk görevinizi tamamlayın',
                icon: 'fa-star',
                unlocked: completedTasks >= 1,
                progress: completedTasks >= 1 ? 100 : 0
            },
            {
                title: 'Üretken',
                description: '10 görev tamamlayın',
                icon: 'fa-fire',
                unlocked: completedTasks >= 10,
                progress: Math.min((completedTasks / 10) * 100, 100)
            },
            {
                title: 'Süper Üretken',
                description: '50 görev tamamlayın',
                icon: 'fa-rocket',
                unlocked: completedTasks >= 50,
                progress: Math.min((completedTasks / 50) * 100, 100)
            },
            {
                title: 'Mükemmeliyetçi',
                description: 'Tüm görevlerinizi tamamlayın',
                icon: 'fa-crown',
                unlocked: totalTasks > 0 && completedTasks === totalTasks,
                progress: totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0
            }
        ];
    }
    
    updateRecentActivity() {
        const activityList = this.element.querySelector('#activityList');
        if (!activityList) return;
        
        // Get recent activities (last 5 completed tasks)
        const recentActivities = state.tasks
            .filter(task => task.status === 'completed' && task.completed_at)
            .sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at))
            .slice(0, 5);
        
        if (recentActivities.length === 0) {
            activityList.innerHTML = '<p class="no-activity">Henüz aktivite yok</p>';
            return;
        }
        
        activityList.innerHTML = recentActivities.map(task => `
            <div class="activity-item">
                <div class="activity-icon">
                    <i class="fas fa-check-circle"></i>
                </div>
                <div class="activity-info">
                    <h4>${escapeHtml(task.title)}</h4>
                    <p>${formatDate(task.completed_at)} tarihinde tamamlandı</p>
                </div>
            </div>
        `).join('');
    }
    
    updateOverdueTasks() {
        const overdueList = this.element.querySelector('#overdueList');
        if (!overdueList) return;
        
        const overdueTasks = state.tasks.filter(task => {
            if (task.status === 'completed' || !task.due_date) return false;
            return new Date(task.due_date) < new Date();
        }).slice(0, 5);
        
        if (overdueTasks.length === 0) {
            overdueList.innerHTML = '<p class="no-overdue">🎉 Geciken görev yok!</p>';
            return;
        }
        
        overdueList.innerHTML = overdueTasks.map(task => `
            <div class="overdue-item" onclick="editTask(${task.id})">
                <div class="overdue-info">
                    <h4>${escapeHtml(task.title)}</h4>
                    <p class="overdue-date">
                        <i class="fas fa-exclamation-triangle"></i>
                        ${formatDate(task.due_date)} tarihinde bitmeli idi
                    </p>
                </div>
                <button class="quick-complete" onclick="event.stopPropagation(); toggleTaskStatus(${task.id})">
                    <i class="fas fa-check"></i>
                </button>
            </div>
        `).join('');
    }
}

// Dashboard Widget Manager
class DashboardManager {
    constructor() {
        this.widgets = [];
        this.defaultWidgets = [
            // Sadece kompakt takvim - diğer widget'lar kaldırıldı
        ];
    }
    
    initializeDashboard() {
        const container = document.getElementById('dashboardWidgets');
        if (!container) return;
        
        // Load saved widget configuration or use defaults
        const savedWidgets = this.loadWidgetConfig();
        const widgetsToShow = savedWidgets.length > 0 ? savedWidgets : this.defaultWidgets;
        
        container.innerHTML = '';
        this.widgets = [];
        
        widgetsToShow.forEach(config => {
            const widget = new DashboardWidget(config.type, config);
            const element = widget.render();
            container.appendChild(element);
            this.widgets.push(widget);
        });
        
        // Update all widgets with current data
        this.updateAllWidgets();
    }
    
    updateAllWidgets() {
        this.widgets.forEach(widget => {
            widget.updateData();
        });
    }
    
    loadWidgetConfig() {
        const saved = localStorage.getItem('dashboard-widgets');
        return saved ? JSON.parse(saved) : [];
    }
    
    saveWidgetConfig() {
        const config = this.widgets.map(widget => ({
            type: widget.type,
            title: widget.config.title,
            size: widget.config.size,
            position: widget.config.position
        }));
        localStorage.setItem('dashboard-widgets', JSON.stringify(config));
    }
}

// Global dashboard manager instance
let dashboardManager = null;

// Dashboard helper functions
window.customizeDashboard = function() {
    showToast('Dashboard özelleştirme özelliği yakında!', 'info');
};

window.toggleWidgetMenu = function(button) {
    // Widget menu functionality
    showToast('Widget menüsü yakında!', 'info');
};

window.changeMonth = function(direction) {
    // Calendar month navigation
    showToast('Takvim navigasyonu yakında!', 'info');
};

window.showDayTasks = function(dateString) {
    const date = new Date(dateString);
    const dayTasks = state.tasks.filter(task => {
        if (!task.due_date) return false;
        const taskDate = new Date(task.due_date);
        return taskDate.toDateString() === date.toDateString();
    });
    
    if (dayTasks.length === 0) {
        showToast('Bu tarihte görev yok', 'info');
        return;
    }
    
    // Show tasks for the day
    const taskTitles = dayTasks.map(task => `• ${task.title}`).join('\n');
    alert(`${date.toLocaleDateString('tr-TR')} tarihindeki görevler:\n\n${taskTitles}`);
};

// Kompakt Takvim Fonksiyonları
function initializeCompactCalendar() {
    const today = new Date();
    updateCalendarMonth(today);
    generateCompactCalendar(today);
}

function updateCalendarMonth(date) {
    const monthEl = document.getElementById('calendarMonth');
    if (monthEl) {
        monthEl.textContent = date.toLocaleDateString('tr-TR', { 
            month: 'long', 
            year: 'numeric' 
        });
    }
}

function generateCompactCalendar(date = new Date()) {
    const calendar = document.getElementById('compactCalendar');
    if (!calendar) return;
    
    const today = new Date();
    const firstDay = new Date(date.getFullYear(), date.getMonth(), 1);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    
    let html = '<div class="compact-weekdays">';
    const weekdays = ['P', 'S', 'Ç', 'P', 'C', 'C', 'P'];
    weekdays.forEach(day => {
        html += `<div class="compact-weekday">${day}</div>`;
    });
    html += '</div><div class="compact-days">';
    
    // Empty cells for days before month starts
    const startDay = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;
    for (let i = 0; i < startDay; i++) {
        html += '<div class="compact-day empty"></div>';
    }
    
    // Days of the month
    for (let day = 1; day <= lastDay.getDate(); day++) {
        const currentDate = new Date(date.getFullYear(), date.getMonth(), day);
        const isToday = currentDate.toDateString() === today.toDateString();
        
        // Check if there are tasks on this day
        const dayTasks = state.tasks.filter(task => {
            if (!task.due_date) return false;
            const taskDate = new Date(task.due_date);
            return taskDate.toDateString() === currentDate.toDateString();
        });
        
        const hasOverdue = dayTasks.some(task => 
            task.status !== 'completed' && new Date(task.due_date) < today
        );
        
        html += `
            <div class="compact-day ${isToday ? 'today' : ''} ${dayTasks.length > 0 ? 'has-tasks' : ''} ${hasOverdue ? 'has-overdue' : ''}" 
                 onclick="showDayTasks('${currentDate.toISOString()}')">
                ${day}
                ${dayTasks.length > 0 ? `<span class="task-dot"></span>` : ''}
            </div>
        `;
    }
    
    html += '</div>';
    calendar.innerHTML = html;
}

let currentCalendarDate = new Date();

window.changeMonth = function(direction) {
    currentCalendarDate.setMonth(currentCalendarDate.getMonth() + direction);
    updateCalendarMonth(currentCalendarDate);
    generateCompactCalendar(currentCalendarDate);
};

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
        // Cache temizleme
        caches.keys().then(cacheNames => {
            cacheNames.forEach(cacheName => {
                if (cacheName !== 'taskflow-v2') {
                    caches.delete(cacheName);
                }
            });
        });
        
        navigator.serviceWorker.register('/sw.js')
            .then(registration => {
                console.log('SW registered: ', registration);
            })
            .catch(registrationError => {
                console.log('SW registration failed: ', registrationError);
            });
    });
}