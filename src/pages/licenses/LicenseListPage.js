/**
 * Pregled licenci — svi zapisi iz istorijata, kroz sve doktore.
 *
 * Za rad sa istorijatom jednog doktora služi kartica člana (Članovi → oko).
 * Ovdje je pregled i traženje po rokovima: istek pojedinačne licence (vodi na
 * produženje) i istek sedmogodišnjeg perioda (vodi na obnavljanje) prate se
 * ODVOJENO, jer kod privremenih licenci to nisu isti datumi.
 *
 * Zapis se ne briše nego stornira — ostaje u istorijatu sa razlogom.
 */
import React, { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import {
  Table,
  Input,
  Button,
  Space,
  Modal,
  Typography,
  message,
  Drawer,
  Spin,
  Form,
  Select,
  Tag,
  Tooltip,
  Checkbox,
} from 'antd';
import { PlusOutlined, EditOutlined, StopOutlined, UndoOutlined, FilePdfOutlined } from '@ant-design/icons';
import {
  useLicenses,
  useLicense,
  useAddLicense,
  useUpdateLicense,
  useVoidLicense,
  useUnvoidLicense,
} from '../../hooks/useLicenses';
import { licensesApi } from '../../core/api/licenses';
import LicenseForm from '../../components/forms/LicenseForm';
import { RokTag } from '../../components/LicenseHistory';
import {
  EXPIRY_FILTER_OPTIONS,
  LICENSE_ACTION,
  LICENSE_ACTION_TAG,
  LICENSE_TYPE_LABELS,
  buildLicensePayload,
  licenseFormValues,
  matchesExpiryFilter,
  periodEndOf,
} from '../../core/constants/license';
import { getApiErrorMessage } from '../../utils/apiError';

const { Search } = Input;
const { Text } = Typography;

export default function LicenseListPage() {
  const { data: licenses = [], isLoading, error } = useLicenses();
  const addLicense = useAddLicense();
  const updateLicense = useUpdateLicense();
  const voidLicense = useVoidLicense();
  const unvoidLicense = useUnvoidLicense();

  const [searchText, setSearchText] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [licenseExpiryFilter, setLicenseExpiryFilter] = useState('all');
  const [periodExpiryFilter, setPeriodExpiryFilter] = useState('all');
  const [showVoided, setShowVoided] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState('add');
  const [editingId, setEditingId] = useState(null);
  const [stornoModal, setStornoModal] = useState({ open: false, item: null });
  const [form] = Form.useForm();
  const [stornoForm] = Form.useForm();

  const { data: editingItem, isLoading: loadingItem } = useLicense(editingId);

  React.useEffect(() => {
    if (!editingItem || drawerMode !== 'edit') return;
    form.setFieldsValue(licenseFormValues(editingItem, dayjs));
  }, [editingItem, drawerMode, form]);

  const filteredLicenses = useMemo(() => {
    let result = Array.isArray(licenses) ? licenses : [];

    if (!showVoided) {
      result = result.filter((l) => !l.is_voided);
    }
    if (typeFilter !== 'all') {
      result = result.filter((l) => l.type === typeFilter);
    }
    if (actionFilter !== 'all') {
      result = result.filter((l) => (l.action || LICENSE_ACTION.issue) === actionFilter);
    }
    if (licenseExpiryFilter !== 'all') {
      result = result.filter((l) => matchesExpiryFilter(l.expires_at, licenseExpiryFilter));
    }
    if (periodExpiryFilter !== 'all') {
      result = result.filter((l) => matchesExpiryFilter(periodEndOf(l), periodExpiryFilter));
    }

    if (searchText.trim()) {
      const trazi = searchText.toLowerCase().trim();
      const dijelovi = trazi.split(/\s+/).filter(Boolean);
      result = result.filter((l) => {
        const broj = (l.license_number || '').toLowerCase();
        const ime = (l.user?.name || '').toLowerCase().trim();
        const prezime = (l.user?.surname || '').toLowerCase().trim();
        const puno = `${ime} ${prezime}`.trim();
        const obrnuto = `${prezime} ${ime}`.trim();

        if (broj.includes(trazi)) return true;
        // Pretraga hvata i faksimil — Komora ga trazi isto kao broj licence.
        if ((l.faksimil_number || '').toLowerCase().includes(trazi)) return true;
        if (dijelovi.length === 1) {
          return ime.includes(dijelovi[0]) || prezime.includes(dijelovi[0]) || puno.includes(dijelovi[0]);
        }
        return (
          puno.includes(trazi) || obrnuto.includes(trazi) || dijelovi.every((dio) => puno.includes(dio))
        );
      });
    }

    return result;
  }, [licenses, searchText, typeFilter, actionFilter, licenseExpiryFilter, periodExpiryFilter, showVoided]);

  const openAddDrawer = () => {
    setDrawerMode('add');
    setEditingId(null);
    form.resetFields();
    form.setFieldsValue({ action: LICENSE_ACTION.issue });
    setDrawerOpen(true);
  };

  const openEditDrawer = (record) => {
    setDrawerMode('edit');
    setEditingId(record.id);
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setEditingId(null);
    form.resetFields();
  };

  const onFormFinish = async (values) => {
    try {
      const payload = buildLicensePayload(values);
      if (!payload.user_id) {
        message.error('Stomatolog je obavezan');
        return;
      }
      if (drawerMode === 'add') {
        await addLicense.mutateAsync(payload);
        message.success('Zapis o licenci je dodat');
      } else {
        await updateLicense.mutateAsync({ id: editingId, ...payload });
        message.success('Zapis je ispravljen');
      }
      closeDrawer();
    } catch (e) {
      message.error(getApiErrorMessage(e, 'Greška pri čuvanju'));
    }
  };

  const storniraj = async () => {
    try {
      const { void_reason: razlog } = await stornoForm.validateFields();
      await voidLicense.mutateAsync({ id: stornoModal.item.id, reason: razlog });
      message.success('Zapis je storniran i ostaje u istorijatu');
      setStornoModal({ open: false, item: null });
      stornoForm.resetFields();
    } catch (e) {
      if (e?.errorFields) return;
      message.error(getApiErrorMessage(e, 'Greška pri storniranju'));
    }
  };

  const otvoriPdf = async (record) => {
    try {
      const blob = await licensesApi.fetchDocumentBlob(record.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      message.error(getApiErrorMessage(e, 'Greška pri otvaranju dokumenta'));
    }
  };

  const columns = [
    {
      title: 'Stomatolog',
      key: 'user',
      width: 170,
      ellipsis: true,
      render: (_, r) => (r.user ? `${r.user.name || ''} ${r.user.surname || ''}`.trim() : '–'),
    },
    { title: '#', dataIndex: 'ordinal', key: 'ordinal', width: 50, render: (v) => v || '–' },
    {
      title: 'Radnja',
      dataIndex: 'action',
      key: 'action',
      width: 125,
      render: (v) => {
        const oznaka = LICENSE_ACTION_TAG[v] || LICENSE_ACTION_TAG.issue;
        return <Tag color={oznaka.color}>{oznaka.label}</Tag>;
      },
    },
    { title: 'Broj', dataIndex: 'license_number', key: 'license_number', width: 90 },
    {
      title: 'Faksimil',
      dataIndex: 'faksimil_number',
      key: 'faksimil_number',
      width: 110,
      // Broj se pise sa razmakom („240 498"), pa ne smije da se lomi.
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
      render: (v) => (v ? v : <Text type="secondary">–</Text>),
    },
    {
      title: 'Vrsta',
      key: 'type',
      width: 140,
      render: (_, r) => (
        <>
          {LICENSE_TYPE_LABELS[r.type] || r.type || '–'}
          {r.kind ? <Text type="secondary"> · {r.kind}</Text> : null}
        </>
      ),
    },
    {
      title: 'Licenca do',
      key: 'expires_at',
      width: 115,
      render: (_, r) => <RokTag date={r.expires_at} soonDays={90} prazno="–" />,
    },
    {
      title: '7-god. period do',
      key: 'period_end',
      width: 140,
      render: (_, r) => <RokTag date={periodEndOf(r)} soonDays={180} prazno="nije unijet" />,
    },
    {
      title: 'PDF',
      key: 'document',
      width: 55,
      align: 'center',
      render: (_, r) =>
        r.has_document ? (
          <Tooltip title="Otvori PDF">
            <Button type="link" icon={<FilePdfOutlined />} onClick={() => otvoriPdf(r)} />
          </Tooltip>
        ) : (
          <Text type="secondary">–</Text>
        ),
    },
    {
      title: 'Akcije',
      key: 'actions',
      width: 110,
      fixed: 'right',
      align: 'right',
      render: (_, record) => (
        <Space size={0}>
          <Tooltip title="Ispravka podatka">
            <Button type="link" icon={<EditOutlined />} onClick={() => openEditDrawer(record)} />
          </Tooltip>
          {record.is_voided ? (
            <Tooltip title="Povuci storniranje">
              <Button
                type="link"
                icon={<UndoOutlined />}
                onClick={async () => {
                  try {
                    await unvoidLicense.mutateAsync(record.id);
                    message.success('Storniranje je povučeno');
                  } catch (e) {
                    message.error(getApiErrorMessage(e, 'Greška'));
                  }
                }}
              />
            </Tooltip>
          ) : (
            <Tooltip title="Storniraj zapis">
              <Button
                type="link"
                danger
                icon={<StopOutlined />}
                onClick={() => {
                  stornoForm.resetFields();
                  setStornoModal({ open: true, item: record });
                }}
              />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  const formLoading = addLicense.isPending || updateLicense.isPending;
  const drawerContent =
    drawerMode === 'edit' && loadingItem ? (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
        <Spin />
      </div>
    ) : (
      <LicenseForm
        form={form}
        onFinish={onFormFinish}
        loading={formLoading}
        submitLabel={drawerMode === 'add' ? 'Dodaj zapis' : 'Sačuvaj ispravku'}
        onCancel={closeDrawer}
        previousPeriodStart={drawerMode === 'edit' ? editingItem?.period_start : null}
      />
    );

  return (
    <div style={{ padding: '0 4px' }}>
      <style>{`
        .licenca-stornirana > td { background: #fff1f0 !important; }
      `}</style>
      <div
        style={{
          marginBottom: 16,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <Text strong style={{ fontSize: 18 }}>
            Pregled licenci
          </Text>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Istorijat pojedinog doktora uređuje se na njegovoj kartici (Članovi → pregled).
            </Text>
          </div>
        </div>
        <Space wrap size="small">
          <Select
            value={typeFilter}
            onChange={setTypeFilter}
            style={{ width: 150 }}
            options={[
              { value: 'all', label: 'Sve vrste' },
              { value: 'permanent', label: 'Stalna' },
              { value: 'temporary', label: 'Privremena' },
            ]}
          />
          <Select
            value={actionFilter}
            onChange={setActionFilter}
            style={{ width: 170 }}
            options={[
              { value: 'all', label: 'Sve radnje' },
              { value: LICENSE_ACTION.issue, label: 'Prvo izdavanje' },
              { value: LICENSE_ACTION.extension, label: 'Produženje' },
              { value: LICENSE_ACTION.renewal, label: 'Obnavljanje' },
            ]}
          />
          <Tooltip title="Istek važenja licence — vodi na produženje">
            <Select
              value={licenseExpiryFilter}
              onChange={setLicenseExpiryFilter}
              style={{ width: 215 }}
              options={EXPIRY_FILTER_OPTIONS.map((o) => ({
                value: o.value,
                label: o.value === 'all' ? 'Istek licence: svi' : `Licenca: ${o.label}`,
              }))}
            />
          </Tooltip>
          <Tooltip title="Istek sedmogodišnjeg licencnog perioda — vodi na obnavljanje">
            <Select
              value={periodExpiryFilter}
              onChange={setPeriodExpiryFilter}
              style={{ width: 225 }}
              options={EXPIRY_FILTER_OPTIONS.map((o) => ({
                value: o.value,
                label: o.value === 'all' ? '7-god. period: svi' : `7-god. period: ${o.label}`,
              }))}
            />
          </Tooltip>
          <Checkbox checked={showVoided} onChange={(e) => setShowVoided(e.target.checked)}>
            Prikaži stornirane
          </Checkbox>
          <Search
            placeholder="Pretraga..."
            allowClear
            onSearch={setSearchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 220, minWidth: 160 }}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={openAddDrawer}>
            Dodaj zapis
          </Button>
        </Space>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={filteredLicenses}
          loading={isLoading}
          scroll={{ x: 1100 }}
          rowClassName={(r) => (r.is_voided ? 'licenca-stornirana' : '')}
          pagination={{
            pageSize: 15,
            showSizeChanger: true,
            showTotal: (t) => `Ukupno: ${t}`,
            size: 'default',
          }}
          size="small"
          locale={{ emptyText: error ? 'Greška pri učitavanju' : 'Nema licenci' }}
          expandable={{
            rowExpandable: (r) => Boolean(r.is_voided || r.note),
            expandedRowRender: (r) => (
              <Space direction="vertical" size={2}>
                {r.is_voided && (
                  <Text type="danger">
                    Storniran {r.voided_at ? dayjs(r.voided_at).format('DD.MM.YYYY') : ''} —{' '}
                    {r.void_reason || 'bez razloga'}
                  </Text>
                )}
                {r.note && <Text type="secondary">Napomena: {r.note}</Text>}
              </Space>
            ),
          }}
        />
      </div>

      <Modal
        title={`Storniranje zapisa #${stornoModal.item?.ordinal || ''}`}
        open={stornoModal.open}
        onOk={storniraj}
        onCancel={() => setStornoModal({ open: false, item: null })}
        okText="Storniraj"
        cancelText="Odustani"
        okButtonProps={{ danger: true }}
        confirmLoading={voidLicense.isPending}
        destroyOnClose
      >
        <Text type="secondary">
          Zapis ostaje u istorijatu sa svojim rednim brojem, ali se više ne računa — ni za važeću licencu, ni za
          sedmogodišnji period. Doktor ga neće vidjeti u svom profilu.
        </Text>
        <Form form={stornoForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="void_reason"
            label="Razlog storniranja"
            rules={[{ required: true, message: 'Razlog je obavezan' }]}
          >
            <Input.TextArea rows={3} maxLength={500} placeholder="npr. greškom evidentirano na pogrešnog doktora" />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={drawerMode === 'add' ? 'Novi zapis o licenci' : 'Ispravka zapisa o licenci'}
        placement="right"
        width={460}
        open={drawerOpen}
        onClose={closeDrawer}
        destroyOnClose
      >
        {drawerContent}
      </Drawer>
    </div>
  );
}
