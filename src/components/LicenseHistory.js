/**
 * Istorijat licenci jednog doktora.
 *
 * Zapisi se nižu hronološki (1, 2, 3…) i nose vrstu radnje, broj, vrstu,
 * važenje, sedmogodišnji period i PDF. Dvije radnje se namjerno razlikuju:
 *  - „Ispravka" mijenja postojeći zapis (greška u podatku) i ne pravi novi;
 *  - „Storniraj" zapis koji je cio greškom evidentiran — ostaje u istorijatu
 *    sa razlogom i rednim brojem, ali ne ulazi u obračun perioda, ne uzima se
 *    za važeću licencu i ne vidi ga doktor.
 */
import React, { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import {
  Table,
  Button,
  Space,
  Tag,
  Tooltip,
  Typography,
  Drawer,
  Modal,
  Form,
  Input,
  message,
  Spin,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  StopOutlined,
  UndoOutlined,
  FilePdfOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import {
  useLicenses,
  useAddLicense,
  useUpdateLicense,
  useVoidLicense,
  useUnvoidLicense,
  useRemoveLicenseDocument,
} from '../hooks/useLicenses';
import { licensesApi } from '../core/api/licenses';
import LicenseForm from './forms/LicenseForm';
import {
  LICENSE_ACTION,
  LICENSE_ACTION_TAG,
  LICENSE_TYPE_LABELS,
  EXPIRY_STATE_COLOR,
  buildLicensePayload,
  currentLicense,
  expiryState,
  formatLicenseDate,
  licenseFormValues,
  periodEndOf,
} from '../core/constants/license';
import { getApiErrorMessage } from '../utils/apiError';

const { Text } = Typography;

const STANJE_TEKST = {
  expired: 'istekla',
  soon: 'ističe uskoro',
  ok: 'važeća',
  none: 'bez datuma',
};

function RokTag({ date, soonDays = 90, prazno = 'bez datuma' }) {
  const { state, days } = expiryState(date, soonDays);
  if (state === 'none') return <Text type="secondary">{prazno}</Text>;
  const opis =
    state === 'expired'
      ? `istekao prije ${Math.abs(days)} dana`
      : state === 'soon'
        ? `još ${days} dana`
        : `još ${days} dana`;
  return (
    <Tooltip title={opis}>
      <Tag color={EXPIRY_STATE_COLOR[state]} style={{ marginInlineEnd: 0 }}>
        {formatLicenseDate(date)}
      </Tag>
    </Tooltip>
  );
}

export default function LicenseHistory({ memberId, memberName = '', memberFaksimil = '', sectionStyle, sectionTitleStyle }) {
  const { data: licenses = [], isLoading } = useLicenses(null, memberId);
  const addLicense = useAddLicense();
  const updateLicense = useUpdateLicense();
  const voidLicense = useVoidLicense();
  const unvoidLicense = useUnvoidLicense();
  const removeDocument = useRemoveLicenseDocument();

  const [drawer, setDrawer] = useState({ open: false, mode: 'add', record: null });
  const [stornoModal, setStornoModal] = useState({ open: false, record: null });
  const [form] = Form.useForm();
  const [stornoForm] = Form.useForm();

  const zapisi = useMemo(
    () => (Array.isArray(licenses) ? licenses.slice().sort((a, b) => (a.ordinal || 0) - (b.ordinal || 0)) : []),
    [licenses]
  );

  const vazeca = useMemo(() => currentLicense(zapisi), [zapisi]);
  const periodKraj = periodEndOf(vazeca);

  /**
   * Broj faksimila koji se nudi u formi novog zapisa: iz najnovijeg
   * nestorniranog zapisa koji ga nosi, a ako ga nijedan ne nosi — sa kartice
   * člana. `zapisi` su sortirani rastuće po rednom broju, pa ide posljednji.
   */
  const faksimilZaPonudu = useMemo(() => {
    const sa = zapisi.filter((z) => !z.is_voided && z.faksimil_number);
    const posljednji = sa.length ? sa[sa.length - 1].faksimil_number : '';
    return posljednji || memberFaksimil || '';
  }, [zapisi, memberFaksimil]);

  const otvoriDodavanje = () => {
    form.resetFields();
    form.setFieldsValue({
      action: zapisi.some((z) => !z.is_voided) ? LICENSE_ACTION.extension : LICENSE_ACTION.issue,
      // Faksimil se najcesce ne mijenja uz produzenje licence, pa se ponudi
      // postojeci: prvo iz najnovijeg zapisa koji ga nosi, pa sa kartice
      // clana (tamo je broj iz starog uvoza za 714 clanova). Nadja ga samo
      // potvrdi ili prepise novim.
      faksimil_number: faksimilZaPonudu || undefined,
    });
    setDrawer({ open: true, mode: 'add', record: null });
  };

  const otvoriIspravku = (record) => {
    form.resetFields();
    form.setFieldsValue(licenseFormValues(record, dayjs));
    setDrawer({ open: true, mode: 'edit', record });
  };

  const zatvoriDrawer = () => {
    setDrawer({ open: false, mode: 'add', record: null });
    form.resetFields();
  };

  const sacuvaj = async (values) => {
    const payload = buildLicensePayload(values, { userId: memberId });
    try {
      if (drawer.mode === 'add') {
        await addLicense.mutateAsync(payload);
        message.success('Zapis je dodat u istorijat');
      } else {
        await updateLicense.mutateAsync({ id: drawer.record.id, ...payload });
        message.success('Zapis je ispravljen');
      }
      zatvoriDrawer();
    } catch (e) {
      message.error(getApiErrorMessage(e, 'Greška pri čuvanju zapisa'));
    }
  };

  const storniraj = async () => {
    try {
      const { void_reason: razlog } = await stornoForm.validateFields();
      await voidLicense.mutateAsync({ id: stornoModal.record.id, reason: razlog });
      message.success('Zapis je storniran i ostaje u istorijatu');
      setStornoModal({ open: false, record: null });
      stornoForm.resetFields();
    } catch (e) {
      if (e?.errorFields) return; // validacija forme
      message.error(getApiErrorMessage(e, 'Greška pri storniranju'));
    }
  };

  const vrati = async (record) => {
    try {
      await unvoidLicense.mutateAsync(record.id);
      message.success('Storniranje je povučeno');
    } catch (e) {
      message.error(getApiErrorMessage(e, 'Greška'));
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

  const obrisiPdf = (record) => {
    Modal.confirm({
      title: 'Ukloniti PDF sa ovog zapisa?',
      content: 'Zapis o licenci ostaje, briše se samo priloženi dokument.',
      okText: 'Ukloni',
      cancelText: 'Odustani',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await removeDocument.mutateAsync(record.id);
          message.success('Dokument je uklonjen');
        } catch (e) {
          message.error(getApiErrorMessage(e, 'Greška'));
        }
      },
    });
  };

  const columns = [
    {
      title: '#',
      dataIndex: 'ordinal',
      key: 'ordinal',
      width: 50,
      render: (v) => v || '–',
    },
    {
      title: 'Radnja',
      dataIndex: 'action',
      key: 'action',
      width: 130,
      render: (v) => {
        const oznaka = LICENSE_ACTION_TAG[v] || LICENSE_ACTION_TAG.issue;
        return <Tag color={oznaka.color}>{oznaka.label}</Tag>;
      },
    },
    {
      title: 'Broj',
      dataIndex: 'license_number',
      key: 'license_number',
      width: 150,
      // Oznaka "vazeca" stoji uz broj, pa uzak stubac lomi broj u tri reda.
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
      render: (v, r) => (
        <Space size={4}>
          <Text strong={!r.is_voided}>{v || '–'}</Text>
          {vazeca && vazeca.id === r.id && <Tag color="green">važeća</Tag>}
        </Space>
      ),
    },
    {
      title: 'Faksimil',
      dataIndex: 'faksimil_number',
      key: 'faksimil_number',
      width: 120,
      // Broj se pise sa razmakom („240 498"), pa ne smije da se lomi.
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
      render: (v) => (v ? <Text>{v}</Text> : <Text type="secondary">–</Text>),
    },
    {
      title: 'Vrsta',
      key: 'type',
      width: 130,
      render: (_, r) => (
        <>
          {LICENSE_TYPE_LABELS[r.type] || r.type || '–'}
          {r.kind ? <Text type="secondary"> · {r.kind}</Text> : null}
        </>
      ),
    },
    {
      title: 'Važenje',
      key: 'validity',
      width: 180,
      render: (_, r) => (
        <Space size={4}>
          <Text type="secondary">{r.issued_at ? formatLicenseDate(r.issued_at) : '?'}</Text>
          <Text type="secondary">–</Text>
          <RokTag date={r.expires_at} soonDays={90} />
        </Space>
      ),
    },
    {
      title: 'Sedmogodišnji period',
      key: 'period',
      width: 190,
      render: (_, r) =>
        r.period_start ? (
          <Space size={4}>
            <Text type="secondary">{formatLicenseDate(r.period_start)}</Text>
            <Text type="secondary">–</Text>
            <RokTag date={periodEndOf(r)} soonDays={180} />
            {r.period_manual && (
              <Tooltip title="Datum je unijet ručno — automatski obračun ga ne mijenja.">
                <Tag>ručno</Tag>
              </Tooltip>
            )}
          </Space>
        ) : (
          <Text type="secondary">nije unijet</Text>
        ),
    },
    {
      title: 'PDF',
      key: 'document',
      width: 70,
      align: 'center',
      render: (_, r) =>
        r.has_document ? (
          <Space size={0}>
            <Tooltip title="Otvori PDF">
              <Button type="link" icon={<FilePdfOutlined />} onClick={() => otvoriPdf(r)} />
            </Tooltip>
            <Tooltip title="Ukloni PDF">
              <Button type="link" danger icon={<DeleteOutlined />} onClick={() => obrisiPdf(r)} />
            </Tooltip>
          </Space>
        ) : (
          <Text type="secondary">–</Text>
        ),
    },
    {
      title: 'Akcije',
      key: 'actions',
      width: 110,
      align: 'right',
      render: (_, r) => (
        <Space size={0}>
          <Tooltip title="Ispravka podatka u ovom zapisu">
            <Button type="link" icon={<EditOutlined />} onClick={() => otvoriIspravku(r)} />
          </Tooltip>
          {r.is_voided ? (
            <Tooltip title="Povuci storniranje">
              <Button type="link" icon={<UndoOutlined />} onClick={() => vrati(r)} />
            </Tooltip>
          ) : (
            <Tooltip title="Storniraj zapis (greškom evidentiran)">
              <Button
                type="link"
                danger
                icon={<StopOutlined />}
                onClick={() => {
                  stornoForm.resetFields();
                  setStornoModal({ open: true, record: r });
                }}
              />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  const sacuvavanje = addLicense.isPending || updateLicense.isPending;

  return (
    <div style={sectionStyle}>
      <style>{`
        .licenca-stornirana > td { background: #fff1f0 !important; }
        .licenca-stornirana > td:not(.ant-table-cell-with-append) { text-decoration: line-through; }
        .licenca-stornirana .ant-tag, .licenca-stornirana .ant-btn { text-decoration: none; }
      `}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ ...sectionTitleStyle, borderLeftColor: '#13c2c2' }}>Licence — istorijat</div>
          <div style={{ marginTop: 6 }}>
            {vazeca ? (
              <Space size={6} wrap>
                <Text type="secondary">Važeća licenca:</Text>
                <Text strong>{vazeca.license_number || '–'}</Text>
                <Text type="secondary">({LICENSE_TYPE_LABELS[vazeca.type] || vazeca.type})</Text>
                <Text type="secondary">važi do</Text>
                <RokTag date={vazeca.expires_at} soonDays={90} />
                <Text type="secondary">· sedmogodišnji period do</Text>
                <RokTag date={periodKraj} soonDays={180} prazno="nije unijet" />
              </Space>
            ) : (
              <Text type="secondary">Doktor nema evidentiranu licencu.</Text>
            )}
          </div>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={otvoriDodavanje}>
          Dodaj zapis
        </Button>
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
          <Spin />
        </div>
      ) : (
        <Table
          rowKey="id"
          columns={columns}
          dataSource={zapisi}
          size="small"
          pagination={false}
          bordered={false}
          style={{ marginTop: 12 }}
          scroll={{ x: 1000 }}
          locale={{ emptyText: 'Nema zapisa o licencama' }}
          rowClassName={(r) => (r.is_voided ? 'licenca-stornirana' : '')}
          expandable={{
            rowExpandable: (r) => Boolean(r.is_voided || r.note),
            expandedRowRender: (r) => (
              <Space direction="vertical" size={2}>
                {r.is_voided && (
                  <Text type="danger">
                    Storniran {r.voided_at ? dayjs(r.voided_at).format('DD.MM.YYYY') : ''} — {r.void_reason || 'bez razloga'}
                  </Text>
                )}
                {r.note && <Text type="secondary">Napomena: {r.note}</Text>}
              </Space>
            ),
          }}
        />
      )}

      <Drawer
        title={
          drawer.mode === 'add'
            ? `Novi zapis o licenci${memberName ? ' — ' + memberName : ''}`
            : `Ispravka zapisa #${drawer.record?.ordinal || ''}`
        }
        placement="right"
        width={460}
        open={drawer.open}
        onClose={zatvoriDrawer}
        destroyOnClose
      >
        <LicenseForm
          form={form}
          onFinish={sacuvaj}
          loading={sacuvavanje}
          memberLocked
          previousPeriodStart={vazeca ? vazeca.period_start : null}
          submitLabel={drawer.mode === 'add' ? 'Dodaj zapis' : 'Sačuvaj ispravku'}
          onCancel={zatvoriDrawer}
        />
      </Drawer>

      <Modal
        title={`Storniranje zapisa #${stornoModal.record?.ordinal || ''}`}
        open={stornoModal.open}
        onOk={storniraj}
        onCancel={() => setStornoModal({ open: false, record: null })}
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
    </div>
  );
}

export { RokTag, STANJE_TEKST };
