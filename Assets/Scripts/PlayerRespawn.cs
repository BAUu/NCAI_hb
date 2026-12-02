using UnityEngine;

public class PlayerRespawn : MonoBehaviour
{
    public float fallY = -10f;        // 이 높이보다 아래로 떨어지면 리스폰
    public Transform respawnPoint;    // 비워두면 시작 위치로 돌아감

    public GameObject respawnEffect;               // 리스폰 이펙트 프리팹
    public Vector3 effectOffset = Vector3.zero;    // 이펙트 위치 보정
    public float effectLifetime = 3f;              // 몇 초 뒤 이펙트 삭제

    private Vector3 _startPos;
    private Quaternion _startRot;
    private CharacterController _cc;

    private void Start()
    {
        _cc = GetComponent<CharacterController>();
        _startPos = transform.position;
        _startRot = transform.rotation;
    }

    private void Update()
    {
        if (transform.position.y < fallY)
            Respawn();
    }

    public void Respawn()
    {
        Vector3 pos = respawnPoint ? respawnPoint.position : _startPos;
        Quaternion rot = respawnPoint ? respawnPoint.rotation : _startRot;

        if (_cc) _cc.enabled = false;   // 핵심: 끄고
        transform.SetPositionAndRotation(pos, rot);
        if (_cc) _cc.enabled = true;    // 다시 켜기

        if (respawnEffect)
        {
            GameObject fx = Instantiate(respawnEffect, pos + effectOffset, Quaternion.identity);
            Destroy(fx, effectLifetime);
        }
    }
}