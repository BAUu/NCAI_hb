using System.Collections;
using UnityEngine;

/// <summary>
/// 트리거 Box에 붙이는 스크립트.
/// 플레이어가 Box(트리거)에 들어오면 연결된 floor가 n초 뒤 떨어지고, 5초 뒤 원위치로 돌아온다.
/// </summary>
[RequireComponent(typeof(Collider))]
public class FallingFloor : MonoBehaviour
{
    [Tooltip("떨어질 플로어 오브젝트 (비워두면 이 오브젝트 자신)")]
    public Transform floor;

    public string playerTag = "Player";
    public float fallDelay = 1f;      // 밟은 뒤 떨어지기까지 n초
    public float resetDelay = 5f;     // 떨어지기 시작한 뒤 원위치까지 5초
    public float gravity = 20f;       // 떨어지는 가속도
    public float shakeAmount = 0.05f; // 떨어지기 전 흔들림 (0이면 안 흔들림)

    private Vector3 _startPos;
    private Quaternion _startRot;
    private bool _running;

    private void Reset()
    {
        GetComponent<Collider>().isTrigger = true;
    }

    private void Start()
    {
        if (floor == null) floor = transform;
        _startPos = floor.position;
        _startRot = floor.rotation;
    }

    private void OnTriggerEnter(Collider other)
    {
        if (_running || !other.CompareTag(playerTag)) return;
        StartCoroutine(FallRoutine());
    }

    private IEnumerator FallRoutine()
    {
        _running = true;

        // 1. n초 대기 (흔들리면서 경고)
        float t = 0f;
        while (t < fallDelay)
        {
            t += Time.deltaTime;
            floor.position = _startPos + Random.insideUnitSphere * shakeAmount;
            yield return null;
        }
        floor.position = _startPos;

        // 2. 낙하
        float velocity = 0f;
        t = 0f;
        while (t < resetDelay)
        {
            t += Time.deltaTime;
            velocity += gravity * Time.deltaTime;
            floor.position += Vector3.down * velocity * Time.deltaTime;
            yield return null;
        }

        // 3. 원위치
        floor.SetPositionAndRotation(_startPos, _startRot);
        _running = false;
    }
}
