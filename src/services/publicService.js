
import api from './api';

const publicService = {
    getStats: async () => {
        const response = await api.get('/public/stats');
        return response.data;
    },
    getLandingNews: async () => {
        const response = await api.get('/news/landing');
        return response.data;
    },
    getLandingHeroCards: async () => {
        const response = await api.get('/public/landing-hero-cards');
        return response.data;
    },
    getAccreditationLevels: async () => {
        const response = await api.get('/public/accreditation/levels');
        return response.data;
    },
    searchAccreditation: async (payload) => {
        const response = await api.post('/public/accreditation/search', payload);
        return response.data;
    },
    getAccreditationDetail: async (id) => {
        const response = await api.get(`/public/accreditation/detail/${id}`);
        return response.data;
    },
    matchJobsByQualification: async ({ level = '', major = '', tracks = '', branch = '' }) => {
        const params = new URLSearchParams();
        if (level) params.set('level', level);
        if (major) params.set('major', major);
        if (tracks) params.set('tracks', tracks);
        if (branch) params.set('branch', branch);
        const response = await api.get(`/public/accreditation/match-jobs?${params.toString()}`);
        return response.data;
    },
    async getSystemSettings() {
        const response = await api.get('/public/settings');
        return response.data;
    },
    async logActivity(action, details = {}) {
        try {
            await api.post('/public/log', { action, details });
        } catch (error) {
            console.error('Log Error:', error);
        }
    }
};

export default publicService;
