import api from './api';

const userService = {
    getProfile: async () => {
        const response = await api.get('/users/profile');
        return response.data;
    },

    getUserProfile: async (id) => {
        const response = await api.get(`/users/profile/${id}`);
        return response.data;
    },

    getStats: async () => {
        const response = await api.get(`/users/stats?_t=${Date.now()}`);
        return response.data;
    },

    getHeatmapStats: async (period = 7) => {
        const response = await api.get(`/users/stats/heatmap?period=${period}&_t=${Date.now()}`);
        return response.data;
    },

    getRadarStats: async () => {
        const response = await api.get(`/users/stats/radar?_t=${Date.now()}`);
        return response.data;
    },

    getMyRanking: async () => {
        const response = await api.get(`/rankings/me?_t=${Date.now()}`);
        return response.data;
    },

    getQualification: async () => {
        const response = await api.get(`/users/qualification?_t=${Date.now()}`);
        return response.data;
    },

    saveQualification: async (data) => {
        const response = await api.put('/users/qualification', data);
        return response.data;
    },

    saveLicense: async (data) => {
        const response = await api.put('/users/license', data);
        return response.data;
    },

    getScholarshipProfile: async () => {
        const response = await api.get(`/users/scholarship-profile?_t=${Date.now()}`);
        return response.data;
    },

    saveScholarshipProfile: async (data) => {
        const response = await api.put('/users/scholarship-profile', data);
        return response.data;
    },

    getEligibleScholarships: async () => {
        const response = await api.get(`/users/eligible-scholarships?_t=${Date.now()}`);
        return response.data;
    },

    clearQualification: async (id = null) => {
        const query = id ? `?id=${encodeURIComponent(id)}` : '';
        const response = await api.delete(`/users/qualification${query}`);
        return response.data;
    },

    getEligibleJobs: async () => {
        const response = await api.get(`/users/eligible-jobs?_t=${Date.now()}`);
        return response.data;
    },

    updateProfile: async (data) => {
        // If data contains file (avatar), we might need to send FormData or let the component handle it?
        // Usually api.js handles JSON. If FormData, Axios auto-detects.
        // But userService.updateProfile might receive FormData object if it's from file upload.
        // If data is just object, we surely send JSON.
        // Let's assume caller sends FormData if needed, or we check.
        const header = data instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : {};
        const response = await api.put('/users/profile', data, { headers: header });
        return response.data;
    },

    updateSettings: async (data) => {
        const response = await api.put('/users/settings', data);
        return response.data;
    },

    deleteAccount: async () => {
        const response = await api.delete('/users/profile');
        return response.data;
    },

    searchUsers: async (query) => {
        const response = await api.get(`/users/search?q=${query}`);
        return response.data;
    },

    deleteAccount: async () => {
        const response = await api.delete('/users/profile');
        return response.data;
    },

    downgradeBusinessAccount: async () => {
        const response = await api.delete('/users/business-profile');
        return response.data;
    },

    getLeaderboard: async () => {
        try {
            const response = await api.get('/users/leaderboard');
            return response.data;
        } catch (error) {
            // Mock fallback if endpoint doesn't exist yet
            return [
                { id: 1, username: 'TopScorer', points: 9500, avatar: '🦊' },
                { id: 2, username: 'StudyMaster', points: 8200, avatar: '🐯' },
                { id: 3, username: 'ExamPro', points: 7100, avatar: '🐼' }
            ];
        }
    }
};

export default userService;
