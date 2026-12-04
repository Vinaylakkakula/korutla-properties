import React, { useState } from 'react';
import { BadgeCheck, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { normalizePhone } from '../../lib/validation';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';

export const DashboardProfile: React.FC = () => {
  const { user, updateProfile } = useAuth();
  const { addToast } = useToast();

  const [name, setName] = useState(user?.name === 'Member' ? '' : user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      addToast('Please enter your name.', 'error');
      return;
    }
    let normalized = '';
    if (phone.trim()) {
      const n = normalizePhone(phone);
      if (!n) {
        addToast('Enter a valid mobile number (e.g. 98765 43210 or +91 98765 43210).', 'error');
        return;
      }
      normalized = n;
    }
    setSaving(true);
    try {
      // Only name and phone are sent. The database refuses any attempt to change the role.
      await updateProfile({ name, phone: normalized });
      addToast('Profile updated.', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Could not save your profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-10 border border-neutral-200/80 shadow-subtle space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-forest">Profile</h2>
        <p className="text-xs text-mutedGray mt-0.5">Your contact details are used when you send inquiries and book visits.</p>
      </div>

      <div className="flex items-center gap-4">
        <img src={user?.photo} alt={user?.name} className="w-16 h-16 rounded-2xl object-cover border-2 border-forest" />
        <div className="text-xs text-mutedGray space-y-1">
          <div className="capitalize font-semibold text-charcoal">{user?.role}</div>
          {user?.email && (
            <div className="flex items-center gap-1">
              {user.email}
              {user.emailVerified && (
                <span className="inline-flex items-center gap-0.5 text-emerald-700">
                  <BadgeCheck className="w-3.5 h-3.5" /> verified
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Full Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Phone Number" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <Input
          label="Email (verified by OTP)"
          value={user?.email || ''}
          disabled
          readOnly
          helperText="Your sign-in email cannot be changed here."
        />
        <Button type="submit" variant="primary" size="md" isLoading={saving} leftIcon={<Save className="w-4 h-4" />}>
          Save Changes
        </Button>
      </form>
    </div>
  );
};

export default DashboardProfile;
