/**
 * Spisak promjena faksimila jednog doktora.
 *
 * Komora je 24.11.2026. izričito rekla da faksimil ne traži dokument —
 * dovoljni su broj i datum izdavanja, odnosno promjene. Trenutni (posljednji)
 * broj se vidi na kartici člana i server ga sam održava.
 */
import React, { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { Table, Button, Space, Tag, Tooltip, Typography, Modal, Form, Input, DatePicker, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { useFaksimil, useAddFaksimil, useUpdateFaksimil, useRemoveFaksimil } from '../hooks/useFaksimil';
import { formatLicenseDate } from '../core/constants/license';
import { getApiErrorMessage } from '../utils/apiError';

const { Text } = Typography;

export default function FaksimilHistory({ memberId, currentNumber, sectionStyle, sectionTitleStyle }) {
  const { data: zapisi = [], isLoading } = useFaksimil(memberId);
  const dodaj = useAddFaksimil();
  const izmijeni = useUpdateFaksimil();
  const ukloni = useRemoveFaksimil();

  const [modal, setModal] = useState({ open: false, record: null });
  const [form] = Form.useForm();

  const spisak = useMemo(() => (Array.isArray(zapisi) ? zapisi : []), [zapisi]);
  const najnoviji = spisak.length ? spisak[0] : null;

  const otvori = (record = null) => {
    form.resetFields();
    if (record) {
      form.setFieldsValue({
        number: record.number,
        issued_at: record.issued_at ? dayjs(record.issued_at) : null,
        note: record.note || undefined,
      });
    }
    setModal({ open: true, record });
  };

  const sacuvaj = async () => {
    try {
      const values = await form.validateFields();
      const payload = {
        number: (values.number || '').trim(),
        issued_at: values.issued_at ? values.issued_at.format('YYYY-MM-DD') : null,
        note: values.note || null,
      };
      if (modal.record) {
        await izmijeni.mutateAsync({ memberId, id: modal.record.id, ...payload });
        message.success('Promjena faksimila je ispravljena');
      } else {
        await dodaj.mutateAsync({ memberId, ...payload });
        message.success('Promjena faksimila je upisana');
      }
      setModal({ open: false, record: null });
      form.resetFields();
    } catch (e) {
      if (e?.errorFields) return;
      message.error(getApiErrorMessage(e, 'Greška pri čuvanju'));
    }
  };

  const obrisi = (record) => {
    Modal.confirm({
      title: 'Obrisati ovu promjenu faksimila?',
      content: 'Briše se samo ovaj red u spisku promjena.',
      okText: 'Obriši',
      cancelText: 'Odustani',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await ukloni.mutateAsync({ memberId, id: record.id });
          message.success('Promjena je obrisana');
        } catch (e) {
          message.error(getApiErrorMessage(e, 'Greška'));
        }
      },
    });
  };

  const columns = [
    {
      title: 'Broj faksimila',
      dataIndex: 'number',
      key: 'number',
      width: 160,
      render: (v, r) => (
        <Space size={6}>
          <Text strong>{v || '–'}</Text>
          {najnoviji && najnoviji.id === r.id && <Tag color="green">trenutni</Tag>}
        </Space>
      ),
    },
    {
      title: 'Datum izdavanja / promjene',
      dataIndex: 'issued_at',
      key: 'issued_at',
      width: 190,
      render: (v) => (v ? formatLicenseDate(v) : <Text type="secondary">bez datuma</Text>),
    },
    {
      title: 'Napomena',
      dataIndex: 'note',
      key: 'note',
      ellipsis: true,
      render: (v) => v || <Text type="secondary">–</Text>,
    },
    {
      title: 'Akcije',
      key: 'actions',
      width: 100,
      align: 'right',
      render: (_, r) => (
        <Space size={0}>
          <Tooltip title="Izmijeni">
            <Button type="link" icon={<EditOutlined />} onClick={() => otvori(r)} />
          </Tooltip>
          <Tooltip title="Obriši">
            <Button type="link" danger icon={<DeleteOutlined />} onClick={() => obrisi(r)} />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div style={sectionStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ ...sectionTitleStyle, borderLeftColor: '#eb2f96' }}>Faksimil — promjene</div>
          <div style={{ marginTop: 6 }}>
            <Text type="secondary">Trenutni broj: </Text>
            <Text strong>{najnoviji?.number || currentNumber || '–'}</Text>
            {!spisak.length && currentNumber && (
              <Text type="secondary"> (upisan prije uvođenja spiska promjena)</Text>
            )}
          </div>
        </div>
        <Button icon={<PlusOutlined />} onClick={() => otvori(null)}>
          Upiši promjenu
        </Button>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={spisak}
        loading={isLoading}
        size="small"
        pagination={false}
        bordered={false}
        style={{ marginTop: 12 }}
        locale={{ emptyText: 'Nema evidentiranih promjena faksimila' }}
      />

      <Modal
        title={modal.record ? 'Izmjena promjene faksimila' : 'Nova promjena faksimila'}
        open={modal.open}
        onOk={sacuvaj}
        onCancel={() => setModal({ open: false, record: null })}
        okText="Sačuvaj"
        cancelText="Odustani"
        confirmLoading={dodaj.isPending || izmijeni.isPending}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="number"
            label="Broj faksimila"
            rules={[{ required: true, message: 'Broj faksimila je obavezan' }]}
          >
            <Input maxLength={64} placeholder="npr. FX-128" />
          </Form.Item>
          <Form.Item name="issued_at" label="Datum izdavanja / promjene">
            <DatePicker format="DD.MM.YYYY" style={{ width: '100%' }} placeholder="Datum" />
          </Form.Item>
          <Form.Item name="note" label="Napomena (opciono)">
            <Input.TextArea rows={2} maxLength={500} placeholder="npr. promjena zbog izmjene imena" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
